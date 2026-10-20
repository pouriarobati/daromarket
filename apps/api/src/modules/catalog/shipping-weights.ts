import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { audit, type Schemas } from '../../foundation/records.js';
import { DomainError, requiredRow, requireVersion } from '../../foundation/domain-error.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import { bumpProduct, getSku } from './application.js';

export function checkedShippingWeight(weight: string, evidence: string): string {
  if (
    !/^[1-9][0-9]{0,4}(?:[.][0-9]{1,3})?$/.test(weight) ||
    Number(weight) > 30000 ||
    Number(weight) <= 0
  )
    throw new DomainError('ValidationError', { reasonCode: 'InvalidVerifiedShippingWeight' });
  if (evidence.trim().length < 8 || evidence.trim().length > 500)
    throw new DomainError('ValidationError', { reasonCode: 'ShippingWeightEvidenceRequired' });
  return weight;
}

/**
 * Catalog edits must not perpetuate missing gross weights. Legacy weights can still
 * be verified through the dedicated SKU-weight editor before editing the product.
 */
export async function assertProductShippingWeights(
  tx: TransactionContext,
  productId: string,
): Promise<void> {
  const result = (
    await sql<{ count: number }>`
      select count(*)::int count from sku
      where product_id=${productId}
        and status<>'archived'
        and (weight_g is null or weight_g<=0)
    `.execute(tx)
  ).rows[0];
  if ((result?.count ?? 0) > 0)
    throw new DomainError('ValidationError', {
      reasonCode: 'ShippingWeightRequiredForProductEdit',
      missingSkuCount: result!.count,
    });
}

export async function updateSkuShippingWeight(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['SkuShippingWeightUpdate'],
): Promise<Schemas['SkuAdmin']> {
  checkedShippingWeight(input.weightG, input.evidenceSource);
  const sku = requiredRow(
    (
      await sql<{
        version: string;
        product_id: string;
        status: string;
        weight_g: string | null;
      }>`select version::text,product_id,status,weight_g::text from sku where id=${id} for update`.execute(
        tx,
      )
    ).rows[0],
  );
  requireVersion(sku.version, expected);
  if (sku.status === 'archived') throw new DomainError('InvalidStateTransition');
  if (sku.weight_g !== null && Number(sku.weight_g) === Number(input.weightG))
    return getSku(tx, id);
  const batchId = randomUUID();
  await sql`update sku set weight_g=${input.weightG},version=version+1,updated_at=now(),updated_by=${actor.principalId}
    where id=${id}`.execute(tx);
  await sql`insert into shipping_weight_verification
    (id,sku_id,previous_weight_g,verified_weight_g,evidence_source,batch_id)
    values (${randomUUID()},${id},${sku.weight_g},${input.weightG},${input.evidenceSource.trim()},${batchId})`.execute(
    tx,
  );
  await bumpProduct(tx, actor, sku.product_id);
  await audit(
    tx,
    actor,
    'catalog.sku.shipping_weight.updated',
    'Sku',
    id,
    ['weight_g'],
    input.reason,
  );
  return getSku(tx, id);
}

export async function listSkuShippingWeightHistory(
  tx: TransactionContext,
  skuId: string,
): Promise<Schemas['SkuShippingWeightHistory']> {
  await getSku(tx, skuId);
  const rows = (
    await sql<{
      id: string;
      previous_weight_g: string | null;
      verified_weight_g: string;
      evidence_source: string;
      verified_at: string;
    }>`select id,previous_weight_g::text,verified_weight_g::text,evidence_source,
    verified_at::text from shipping_weight_verification where sku_id=${skuId}
    order by verified_at desc,id desc limit 101`.execute(tx)
  ).rows;
  return {
    items: rows.slice(0, 100).map((r) => ({
      id: r.id,
      previousWeightG: r.previous_weight_g,
      verifiedWeightG: r.verified_weight_g,
      evidenceSource: r.evidence_source,
      verifiedAt: new Date(r.verified_at).toISOString(),
    })),
    hasMore: rows.length > 100,
  };
}

export async function missingShippingWeights(
  tx: TransactionContext,
  afterId?: string,
): Promise<Schemas['SkuShippingWeightMissingPage']> {
  const rows = (
    await sql<{
      id: string;
      code: string;
      title: string;
    }>`select s.id,s.code,p.title from sku s join product p on p.id=s.product_id
    where s.status='enabled' and s.weight_g is null and (${afterId ?? null}::uuid is null or s.id > ${afterId ?? null}::uuid)
    order by s.id limit 501`.execute(tx)
  ).rows;
  const items = rows
    .slice(0, 500)
    .map((r) => ({ skuId: r.id, skuCode: r.code, productTitle: r.title }));
  return { items, nextCursor: rows.length > 500 ? items.at(-1)!.skuId : null };
}

export function matchesExportedSku(
  skuCode: string,
  productTitle: string,
  actualCode: string,
  actualTitle: string,
): boolean {
  const normalize = (value: string) => value.normalize('NFKC').trim();
  return (
    normalize(skuCode) === normalize(actualCode) &&
    normalize(productTitle) === normalize(actualTitle)
  );
}

export async function bulkSkuShippingWeights(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['SkuShippingWeightBatch'],
): Promise<Schemas['SkuShippingWeightBulkResult']> {
  const unique = new Set<string>();
  for (const row of input.rows) {
    checkedShippingWeight(row.weightG, row.evidenceSource);
    if (unique.has(row.skuId))
      throw new DomainError('ValidationError', { reasonCode: 'DuplicateSkuWeightRow' });
    unique.add(row.skuId);
  }
  const rows = [...input.rows].sort((a, b) => a.skuId.localeCompare(b.skuId));
  let eligible = 0,
    alreadyWeighted = 0;
  const touched = new Set<string>();
  const batchId = randomUUID();
  for (const row of rows) {
    const sku = requiredRow(
      (
        await sql<{
          product_id: string;
          weight_g: string | null;
          code: string;
          title: string;
          status: string;
        }>`select s.product_id,s.weight_g::text,s.code,p.title,s.status from sku s join product p on p.id=s.product_id where s.id=${row.skuId} for update of s`.execute(
          tx,
        )
      ).rows[0],
    );
    if (sku.status === 'archived') throw new DomainError('InvalidStateTransition');
    if (!matchesExportedSku(row.skuCode, row.productTitle, sku.code, sku.title))
      throw new DomainError('ValidationError', { reasonCode: 'SkuWeightCsvIdentityMismatch' });
    if (sku.weight_g !== null) {
      alreadyWeighted++;
      continue;
    }
    eligible++;
    if (!input.dryRun) {
      await sql`update sku set weight_g=${row.weightG},version=version+1,updated_at=now(),updated_by=${actor.principalId}
        where id=${row.skuId} and weight_g is null`.execute(tx);
      await sql`insert into shipping_weight_verification
        (id,sku_id,previous_weight_g,verified_weight_g,evidence_source,batch_id)
        values (${randomUUID()},${row.skuId},null,${row.weightG},${row.evidenceSource.trim()},${batchId})`.execute(
        tx,
      );
      await audit(
        tx,
        actor,
        'catalog.sku.shipping_weight.imported',
        'Sku',
        row.skuId,
        ['weight_g'],
        'Verified shipping weight CSV',
      );
      touched.add(sku.product_id);
    }
  }
  if (!input.dryRun) for (const id of touched) await bumpProduct(tx, actor, id);
  return { eligible, alreadyWeighted, total: rows.length, applied: input.dryRun ? 0 : eligible };
}
