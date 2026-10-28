import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { audit, value, type Schemas } from '../../foundation/records.js';
import { DomainError, requiredRow, requireVersion } from '../../foundation/domain-error.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
export async function getProduct(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['ProductAdmin']> {
  return value(
    tx,
    sql`select jsonb_build_object('id',p.id,'version',p.version::text,'title',title,'shortDescription',short_description,
    'body',body_document,'quickView',quick_view,'brandId',brand_id,'categoryIds',coalesce((select jsonb_agg(category_id order by category_id) from product_category where product_id=p.id),'[]'::jsonb),
    'primaryCategoryId',primary_category_id,'attributes','[]'::jsonb,'variantAxisIds','[]'::jsonb,
    'saleChannelMode',sale_channel_mode,'effectiveSaleChannel',sale.effective_channel,
    'saleChannelSource',sale.source,'saleChannelSourceCategoryId',sale.source_category_id,
    'shippingWeightMissing',coalesce((select bool_or(s.weight_g is null or s.weight_g<=0)
      from sku s where s.product_id=p.id and s.status<>'archived'),true),
    'active',active,'createdAt',created_at,'updatedAt',updated_at) as value
    from product p cross join lateral resolve_product_sale_channel(p.id) sale where p.id=${id}`,
  );
}
export async function lockProduct(
  tx: TransactionContext,
  id: string,
  expected?: string,
): Promise<Schemas['ProductAdmin']> {
  requiredRow(
    (await sql<{ id: string }>`select id from product where id=${id} for update`.execute(tx))
      .rows[0],
  );
  const product = await getProduct(tx, id);
  if (expected !== undefined) requireVersion(product.version, expected);
  return product;
}
export async function bumpProduct(
  tx: TransactionContext,
  actor: Actor,
  id: string,
): Promise<string> {
  return requiredRow(
    (
      await sql<{
        version: string;
      }>`update product set version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode} where id=${id} returning version`.execute(
        tx,
      )
    ).rows[0],
  ).version;
}
export function validText(input: string): string {
  const text = input.trim();
  if (!text || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/.test(text))
    throw new DomainError('ValidationError');
  return text;
}
async function validateReferences(
  tx: TransactionContext,
  brandId: string | null,
  categoryIds: string[],
): Promise<void> {
  if (new Set(categoryIds).size !== categoryIds.length) throw new DomainError('ValidationError');
  if (brandId)
    requiredRow(
      (
        await sql<{
          id: string;
        }>`select id from brand where id=${brandId} and status='active' for share`.execute(tx)
      ).rows[0],
    );
  for (const id of [...categoryIds].sort())
    requiredRow(
      (
        await sql<{
          id: string;
        }>`select id from category where id=${id} and status<>'archived' for share`.execute(tx)
      ).rows[0],
    );
}
function primary(ids: string[], id: string | null | undefined): string | null {
  const chosen = id ?? (ids.length === 1 ? ids[0]! : null);
  if ((chosen && !ids.includes(chosen)) || (ids.length > 1 && !chosen))
    throw new DomainError('ValidationError');
  return chosen;
}
const EMPTY_QUICK_VIEW: Schemas['ProductQuickViewPresentation'] = {
  tags: [],
  facts: [],
  benefits: [],
  labels: [],
};
function quickText(input: string, maxLength: number): string {
  const text = validText(input);
  if (text.length > maxLength) throw new DomainError('ValidationError');
  return text;
}

async function normalizeQuickView(
  tx: TransactionContext,
  input: Schemas['ProductQuickViewPresentation'] | null | undefined,
): Promise<Schemas['ProductQuickViewPresentation']> {
  if (!input) return EMPTY_QUICK_VIEW;
  if (
    input.tags.length > 8 ||
    input.facts.length > 4 ||
    input.benefits.length > 8 ||
    input.labels.length > 4
  )
    throw new DomainError('ValidationError');

  const definitionIds = [
    ...input.tags.map((item) => item.definitionId),
    ...input.facts.map((item) => item.definitionId),
    ...input.labels.map((item) => item.definitionId),
  ].filter((id): id is string => id !== null);
  const uniqueDefinitionIds = [...new Set(definitionIds)];
  const definitions = new Map<
    string,
    {
      id: string;
      kind: Schemas['ProductPresentationDefinitionKind'];
      name: string;
      icon_key: Schemas['ProductPresentationIconKey'];
      value_mode: Schemas['ProductPresentationValueMode'];
      status: Schemas['ProductPresentationDefinitionStatus'];
    }
  >();
  if (uniqueDefinitionIds.length) {
    const rows = (
      await sql<{
        id: string;
        kind: Schemas['ProductPresentationDefinitionKind'];
        name: string;
        icon_key: Schemas['ProductPresentationIconKey'];
        value_mode: Schemas['ProductPresentationValueMode'];
        status: Schemas['ProductPresentationDefinitionStatus'];
      }>`
        select id,kind,name,icon_key,value_mode,status
        from product_presentation_definition
        where id in (${sql.join(uniqueDefinitionIds.map((id) => sql`${id}`))})
      `.execute(tx)
    ).rows;
    for (const row of rows) definitions.set(row.id, row);
    if (definitions.size !== uniqueDefinitionIds.length)
      throw new DomainError('ValidationError', { reasonCode: 'UnknownPresentationDefinition' });
  }

  const normalizeItem = (
    item: Schemas['ProductQuickViewItem'],
    expectedKind: 'tag' | 'marketing_label',
  ): Schemas['ProductQuickViewItem'] => {
    if (item.definitionId === null)
      return {
        definitionId: null,
        label: quickText(item.label, 80),
        iconKey: item.iconKey,
        value: item.value === null ? null : quickText(item.value, 160),
      };
    const definition = definitions.get(item.definitionId);
    if (!definition || definition.kind !== expectedKind || definition.status !== 'active')
      throw new DomainError('ValidationError', { reasonCode: 'InvalidPresentationDefinition' });
    let value: string | null = null;
    if (definition.value_mode === 'text') {
      if (item.value === null)
        throw new DomainError('ValidationError', { reasonCode: 'PresentationValueRequired' });
      value = quickText(item.value, 160);
    }
    return {
      definitionId: definition.id,
      label: definition.name,
      iconKey: definition.icon_key,
      value,
    };
  };

  const tags = input.tags.map((item) => normalizeItem(item, 'tag'));
  const labels = input.labels.map((item) => normalizeItem(item, 'marketing_label'));
  const benefits = input.benefits.map((item) => quickText(item, 240));
  const facts = input.facts.map((fact): Schemas['ProductQuickViewFact'] => {
    if (fact.definitionId === null)
      return {
        definitionId: null,
        label: quickText(fact.label, 80),
        iconKey: fact.iconKey,
        value: quickText(fact.value, 160),
      };
    const definition = definitions.get(fact.definitionId);
    if (!definition || definition.kind !== 'fact' || definition.status !== 'active')
      throw new DomainError('ValidationError', { reasonCode: 'InvalidPresentationDefinition' });
    return {
      definitionId: definition.id,
      label: definition.name,
      iconKey: definition.icon_key,
      value: quickText(fact.value, 160),
    };
  });

  for (const keys of [
    tags.map((item) => item.definitionId ?? item.label),
    facts.map((item) => item.definitionId ?? item.label),
    labels.map((item) => item.definitionId ?? item.label),
    benefits,
  ])
    if (new Set(keys).size !== keys.length) throw new DomainError('ValidationError');

  return { tags, benefits, labels, facts };
}
function bodyValid(body: Schemas['ContentDocument'] | null | undefined): void {
  if (!body) return;
  const seen = new Set<string>();
  for (const block of body.blocks) {
    if (seen.has(block.id)) throw new DomainError('ValidationError');
    seen.add(block.id);
    if (
      block.type === 'list'
        ? !block.items?.length || block.text !== undefined || block.level !== undefined
        : block.text === undefined ||
          block.items !== undefined ||
          (block.type === 'heading' ? block.level === undefined : block.level !== undefined)
    )
      throw new DomainError('ValidationError');
  }
}
export async function recordEligibility(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  version: string,
  previous: string | null,
  next: string,
  policy: string,
  reason: string,
): Promise<void> {
  await sql`insert into product_sale_eligibility_history(id,product_id,product_version,previous_status,next_status,policy_reference,reason,actor_principal_id,actor_service_code,operation_id,request_id)
    values(${randomUUID()},${id},${version},${previous},${next},${policy},${reason},${actor.principalId},${actor.serviceCode},${actor.operationId},${actor.requestId})`.execute(
    tx,
  );
}
export async function createProduct(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['ProductCreate'],
): Promise<Schemas['ProductAdmin']> {
  if (input.attributes?.length || input.variantAxisIds?.length)
    throw new DomainError('PolicyUnresolved', { reasonCode: 'VariantConfigurationRequired' });
  bodyValid(input.body);
  const ids = input.categoryIds ?? [];
  await validateReferences(tx, input.brandId ?? null, ids);
  const id = randomUUID();
  const primaryId = primary(ids, input.primaryCategoryId);
  if (input.saleChannelMode === 'inherit_from_category' && !primaryId)
    throw new DomainError('ValidationError', {
      reasonCode: 'PrimaryCategoryRequiredForInheritedSaleChannel',
    });
  const quickView = await normalizeQuickView(tx, input.quickView);
  await sql`insert into product(id,title,short_description,body_document,body_schema_version,quick_view,brand_id,status,active,primary_category_id,sale_channel_mode,created_by,updated_by)
    values(${id},${validText(input.title)},${input.shortDescription ?? null},${input.body ? JSON.stringify(input.body) : null}::jsonb,${input.body ? 1 : null},${JSON.stringify(quickView)}::jsonb,${input.brandId ?? null},'draft',${input.active ?? true},${primaryId},${input.saleChannelMode},${actor.principalId},${actor.principalId})`.execute(
    tx,
  );
  for (const category of ids)
    await sql`insert into product_category(product_id,category_id,assigned_by) values(${id},${category},${actor.principalId})`.execute(
      tx,
    );
  await audit(tx, actor, 'catalog.product.create', 'Product', id, [
    'title',
    'categories',
    'brand',
    'quickView',
    'active',
    'saleChannelMode',
  ]);
  return getProduct(tx, id);
}
export async function updateProduct(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['ProductPatch'],
): Promise<Schemas['ProductAdmin']> {
  const before = await getProduct(tx, id);
  const ids = input.categoryIds ?? before.categoryIds;
  const brand = input.brandId === undefined ? before.brandId : input.brandId;
  await validateReferences(tx, brand, ids);
  const locked = await lockProduct(tx, id);
  requireVersion(locked.version, expected);
  if (input.attributes?.length) throw new DomainError('PolicyUnresolved');
  bodyValid(input.body);
  const primaryId = primary(
    ids,
    input.primaryCategoryId === undefined
      ? input.categoryIds
        ? undefined
        : before.primaryCategoryId
      : input.primaryCategoryId,
  );
  const body = input.body === undefined ? before.body : input.body;
  const quickView =
    input.quickView === undefined
      ? await normalizeQuickView(tx, before.quickView)
      : await normalizeQuickView(tx, input.quickView);
  const saleChannelMode = input.saleChannelMode ?? before.saleChannelMode;
  if (saleChannelMode === 'inherit_from_category' && !primaryId)
    throw new DomainError('ValidationError', {
      reasonCode: 'PrimaryCategoryRequiredForInheritedSaleChannel',
    });
  await sql`update product set title=${input.title === undefined ? before.title : validText(input.title)},short_description=${input.shortDescription === undefined ? before.shortDescription : input.shortDescription},
    body_document=${body ? JSON.stringify(body) : null}::jsonb,body_schema_version=${body ? 1 : null},quick_view=${JSON.stringify(quickView)}::jsonb,brand_id=${brand},primary_category_id=${primaryId},
    sale_channel_mode=${saleChannelMode},active=${input.active === undefined ? before.active : input.active} where id=${id}`.execute(
    tx,
  );
  if (input.categoryIds) {
    await sql`delete from product_category where product_id=${id}`.execute(tx);
    for (const category of ids)
      await sql`insert into product_category(product_id,category_id,assigned_by) values(${id},${category},${actor.principalId})`.execute(
        tx,
      );
  }
  await bumpProduct(tx, actor, id);
  await audit(tx, actor, 'catalog.product.update', 'Product', id, Object.keys(input));
  return getProduct(tx, id);
}
export async function lifecycle(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  version: string,
  from: string | null,
  to: string,
  reason: string,
  policy: string | null,
): Promise<void> {
  await sql`insert into product_lifecycle(id,product_id,product_version,from_state,to_state,reason,policy_version,actor_principal_id,actor_service_code,operation_id,request_id)
    values(${randomUUID()},${id},${version},${from},${to},${reason},${policy},${actor.principalId},${actor.serviceCode},${actor.operationId},${actor.requestId})`.execute(
    tx,
  );
}
export async function transitionProduct(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  target: 'archived',
  reason: string,
): Promise<Schemas['ProductAdmin']> {
  const before = await lockProduct(tx, id);
  requireVersion(before.version, expected);
  const legacy = requiredRow(
    (
      await sql<{ status: string }>`select status from product where id=${id} for update`.execute(
        tx,
      )
    ).rows[0],
  );
  await sql`update product set status=${target},active=false,archived_at=now() where id=${id}`.execute(
    tx,
  );
  const version = await bumpProduct(tx, actor, id);
  await lifecycle(tx, actor, id, version, legacy.status, target, reason, null);
  await audit(tx, actor, 'catalog.product.legacy-transition', 'Product', id, ['active'], reason);
  return getProduct(tx, id);
}
export async function eligibility(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['SaleEligibilityChange'],
): Promise<Schemas['ProductAdmin']> {
  const before = await lockProduct(tx, id);
  requireVersion(before.version, expected);
  const legacy = requiredRow(
    (
      await sql<{
        sale_eligibility_status: string;
      }>`select sale_eligibility_status from product where id=${id} for update`.execute(tx)
    ).rows[0],
  );
  await sql`update product set sale_eligibility_status=${input.status} where id=${id}`.execute(tx);
  const version = await bumpProduct(tx, actor, id);
  await recordEligibility(
    tx,
    actor,
    id,
    version,
    legacy.sale_eligibility_status,
    input.status,
    input.policyReference,
    input.reason,
  );
  await audit(
    tx,
    actor,
    'catalog.product.eligibility',
    'Product',
    id,
    ['sale_eligibility'],
    input.reason,
  );
  return getProduct(tx, id);
}
export async function getSku(tx: TransactionContext, id: string): Promise<Schemas['SkuAdmin']> {
  return value(
    tx,
    sql`select jsonb_build_object('id',id,'version',version::text,'productId',product_id,'code',code,'barcode',barcode,'options','[]'::jsonb,'attributes','[]'::jsonb,
    'weightG',weight_g::text,'lengthMm',length_mm::text,'widthMm',width_mm::text,'heightMm',height_mm::text,'status',status) as value from sku where id=${id}`,
  );
}
export async function skuList(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['SkuAdminPage']> {
  const ids = (
    await sql<{
      id: string;
    }>`select id from sku where product_id=${id} order by id limit 101`.execute(tx)
  ).rows;
  if (ids.length > 100)
    throw new DomainError('Conflict', { reasonCode: 'ProductRepresentationTooLarge' });
  return {
    items: await Promise.all(ids.map((r) => getSku(tx, r.id))),
    pageInfo: { hasNextPage: false, nextCursor: null },
  };
}
export async function createSku(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['SkuCreate'],
): Promise<Schemas['SkuAdmin']> {
  const product = await lockProduct(tx, id);
  requireVersion(product.version, expected);
  if (input.weightG !== undefined)
    throw new DomainError('ValidationError', { reasonCode: 'ShippingWeightEvidenceRequired' });
  if (input.options.length || input.attributes?.length || product.variantAxisIds.length)
    throw new DomainError('PolicyUnresolved', { reasonCode: 'VariantConfigurationRequired' });
  const skuId = randomUUID();
  const code = validText(input.code).normalize('NFC');
  await sql`insert into sku(id,product_id,option_signature,code,barcode,status,weight_g,length_mm,width_mm,height_mm,created_by,updated_by)
    values(${skuId},${id},'',${code},${input.barcode ?? null},'disabled',${input.weightG ?? null},${input.lengthMm ?? null},${input.widthMm ?? null},${input.heightMm ?? null},${actor.principalId},${actor.principalId})`.execute(
    tx,
  );
  await bumpProduct(tx, actor, id);
  await audit(tx, actor, 'catalog.sku.create', 'Sku', skuId, ['identity']);
  return getSku(tx, skuId);
}
export async function skuTransition(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  target: 'enabled' | 'disabled' | 'archived',
  reason: string,
): Promise<Schemas['SkuAdmin']> {
  const before = await getSku(tx, id);
  await lockProduct(tx, before.productId);
  const current = requiredRow(
    (
      await sql<{
        version: string;
        status: string;
      }>`select version,status from sku where id=${id} for update`.execute(tx)
    ).rows[0],
  );
  requireVersion(current.version, expected);
  if (current.status === 'archived' || current.status === target)
    throw new DomainError('InvalidStateTransition');
  await sql`update sku set status=${target},archived_at=${target === 'archived' ? sql`now()` : null},version=version+1,updated_at=now(),updated_by=${actor.principalId} where id=${id}`.execute(
    tx,
  );
  await bumpProduct(tx, actor, before.productId);
  await audit(tx, actor, 'catalog.sku.' + target, 'Sku', id, ['status'], reason);
  return getSku(tx, id);
}
export async function assertSku(tx: TransactionContext, id: string): Promise<void> {
  requiredRow(
    (
      await sql<{
        id: string;
      }>`select s.id from sku s join product p on p.id=s.product_id where s.id=${id} and s.status<>'archived' for share of s,p`.execute(
        tx,
      )
    ).rows[0],
  );
}
