import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { audit, type Schemas } from '../../foundation/records.js';
import { DomainError, requiredRow, requireVersion } from '../../foundation/domain-error.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import { mediaView, requireReady } from '../media/application.js';
import { bumpProduct, lockProduct } from './application.js';
export async function usage(
  tx: TransactionContext,
  id: string,
  origin: string,
): Promise<Schemas['MediaUsage']> {
  const r = requiredRow(
    (
      await sql<{
        id: string;
        version: string;
        product_id: string;
        media_asset_id: string;
        position: number;
        is_primary: boolean;
        alt_text: string;
        presentation_preset: Schemas['MediaPresentationPreset'];
      }>`select id,version,product_id,media_asset_id,position,is_primary,alt_text,presentation_preset from product_media where id=${id}`.execute(
        tx,
      )
    ).rows[0],
  );
  return {
    id: r.id,
    version: r.version,
    ownerId: r.product_id,
    assetId: r.media_asset_id,
    position: r.position,
    isPrimary: r.is_primary,
    alt: r.alt_text,
    presentationPreset: r.presentation_preset,
    media: await mediaView(tx, r.media_asset_id, origin, r.alt_text),
  };
}
export async function usages(
  tx: TransactionContext,
  id: string,
  origin: string,
): Promise<Schemas['MediaUsagePage']> {
  const ids = (
    await sql<{
      id: string;
    }>`select id from product_media where product_id=${id} order by position limit 101`.execute(tx)
  ).rows;
  if (ids.length > 100) throw new DomainError('Conflict');
  return {
    items: await Promise.all(ids.map((r) => usage(tx, r.id, origin))),
    pageInfo: { nextCursor: null, hasNextPage: false },
  };
}
export async function attach(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['MediaAttach'],
  origin: string,
): Promise<{ body: Schemas['MediaUsage']; ownerVersion: string }> {
  const product = await lockProduct(tx, id);
  requireVersion(product.version, expected);
  await requireReady(tx, input.assetId);
  const usageId = randomUUID();
  const position = (
    await sql<{
      n: number;
    }>`select coalesce(max(position)+1,0)::int as n from product_media where product_id=${id}`.execute(
      tx,
    )
  ).rows[0]!.n;
  if (position >= 100) throw new DomainError('Conflict');
  await sql`insert into product_media(id,product_id,media_asset_id,position,is_primary,alt_text,presentation_preset,attached_by) values(${usageId},${id},${input.assetId},${position},false,${input.alt},${input.presentationPreset ?? 'auto'},${actor.principalId})`.execute(
    tx,
  );
  const ownerVersion = await bumpProduct(tx, actor, id);
  await audit(tx, actor, 'catalog.product.media.attach', 'Product', id, ['media']);
  return { body: await usage(tx, usageId, origin), ownerVersion };
}
export async function changeUsage(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  usageId: string,
  expected: string | undefined,
  action: 'primary' | 'detach' | 'alt',
  alt: string,
  origin: string,
  presentationPreset?: Schemas['MediaPresentationPreset'],
): Promise<{ body: Schemas['MediaUsage'] | Schemas['Command']; ownerVersion: string }> {
  const product = await lockProduct(tx, id);
  requireVersion(product.version, expected);
  const before = await usage(tx, usageId, origin);
  if (before.ownerId !== id) throw new DomainError('ResourceNotFound');
  await requireReady(tx, before.assetId);
  if (action === 'primary') {
    await sql`update product_media set is_primary=false where product_id=${id}`.execute(tx);
    await sql`update product_media set is_primary=true,version=version+1,updated_at=now() where id=${usageId}`.execute(
      tx,
    );
  } else if (action === 'alt')
    await sql`update product_media set alt_text=${alt},presentation_preset=${presentationPreset ?? before.presentationPreset},version=version+1,updated_at=now() where id=${usageId}`.execute(
      tx,
    );
  else {
    await sql`delete from product_media where id=${usageId}`.execute(tx);
    await sql`update product_media set position=position-1,version=version+1,updated_at=now() where product_id=${id} and position>${before.position}`.execute(
      tx,
    );
  }
  const ownerVersion = await bumpProduct(tx, actor, id);
  await audit(tx, actor, 'catalog.product.media.' + action, 'Product', id, ['media']);
  return {
    body:
      action === 'alt'
        ? await usage(tx, usageId, origin)
        : {
            operationId: actor.operationId,
            resourceId: id,
            version: ownerVersion,
            state: product.active ? 'active' : 'inactive',
          },
    ownerVersion,
  };
}
export async function reorder(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  ordered: string[],
): Promise<Schemas['Command']> {
  const product = await lockProduct(tx, id);
  requireVersion(product.version, expected);
  const existing = (
    await sql<{ id: string }>`select id from product_media where product_id=${id}`.execute(tx)
  ).rows;
  if (
    existing.length !== ordered.length ||
    new Set(ordered).size !== ordered.length ||
    existing.some((r) => !ordered.includes(r.id))
  )
    throw new DomainError('ValidationError');
  for (let i = 0; i < ordered.length; i++)
    await sql`update product_media set position=${i},version=version+1,updated_at=now() where id=${ordered[i]}`.execute(
      tx,
    );
  const version = await bumpProduct(tx, actor, id);
  await audit(tx, actor, 'catalog.product.media.reorder', 'Product', id, ['media_order']);
  return {
    operationId: actor.operationId,
    resourceId: id,
    version,
    state: product.active ? 'active' : 'inactive',
  };
}
export async function assertNoMediaReferences(tx: TransactionContext, id: string): Promise<void> {
  const n = (
    await sql<{
      n: string;
    }>`select count(*)::text as n from product_media where media_asset_id=${id}`.execute(tx)
  ).rows[0]!.n;
  if (n !== '0') throw new DomainError('Conflict', { reasonCode: 'ActiveReferences' });
}
export async function mediaRefs(
  tx: TransactionContext,
  productIds: string[],
): Promise<
  Array<{
    productId: string;
    assetId: string;
    alt: string;
    isPrimary: boolean;
    position: number;
    presentationPreset: Schemas['MediaPresentationPreset'];
  }>
> {
  return productIds.length
    ? (
        await sql<{
          productId: string;
          assetId: string;
          alt: string;
          isPrimary: boolean;
          position: number;
          presentationPreset: Schemas['MediaPresentationPreset'];
        }>`select product_id as "productId",media_asset_id as "assetId",alt_text as alt,is_primary as "isPrimary",position,presentation_preset as "presentationPreset"
    from product_media where product_id in (${sql.join(productIds)}) order by is_primary desc,position,id`.execute(
          tx,
        )
      ).rows
    : [];
}
