import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { appendEvent, audit, value, type Schemas } from '../../foundation/records.js';
import { DomainError, requiredRow, requireVersion } from '../../foundation/domain-error.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import { requireReady } from '../media/application.js';

export async function structureVersion(tx: TransactionContext, lock = false): Promise<string> {
  return requiredRow(
    (
      await sql<{
        version: string;
      }>`select version from taxonomy_structure where scope_code='public' ${lock ? sql`for update` : sql``}`.execute(
        tx,
      )
    ).rows[0],
  ).version;
}
export async function getBrand(tx: TransactionContext, id: string): Promise<Schemas['BrandAdmin']> {
  return value(
    tx,
    sql`select jsonb_build_object('id',id,'version',version::text,'name',name,'description',description,'mediaAssetId',media_asset_id,'status',status) as value from brand where id=${id}`,
  );
}
export async function getCategory(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['CategoryAdmin']> {
  return value(
    tx,
    sql`select jsonb_build_object('id',id,'version',version::text,'name',name,'description',description,'mediaAssetId',media_asset_id,
    'parentId',parent_id,'position',position,'status',status,'saleChannelPolicy',sale_channel_policy,
    'structureVersion',(select version::text from taxonomy_structure where scope_code='public')) as value from category where id=${id}`,
  );
}
export async function createBrand(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['BrandCreate'],
): Promise<Schemas['BrandAdmin']> {
  const id = randomUUID();
  await sql`insert into brand(id,name,description,status,media_asset_id,created_by,updated_by)
    values(${id},${input.name.trim()},${input.description ?? null},'active',${input.mediaAssetId ?? null},${actor.principalId},${actor.principalId})`.execute(
    tx,
  );
  if (input.mediaAssetId)
    await sql`insert into media_retention_hold(id,asset_id,owner_type,owner_id,reason_code)
      values(${randomUUID()},${input.mediaAssetId},'brand_logo',${id},'brand.logo.active')`.execute(
      tx,
    );
  await audit(tx, actor, 'catalog.brand.create', 'Brand', id, [
    'name',
    'description',
    ...(input.mediaAssetId ? ['mediaAssetId'] : []),
  ]);
  await appendEvent(tx, actor, 'taxonomy.brand.changed.v1', 'Brand', id, '1', {
    brandId: id,
    brandVersion: '1',
    changedFieldCodes: ['created'],
  });
  return getBrand(tx, id);
}
export async function updateBrand(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['BrandPatch'],
): Promise<Schemas['BrandAdmin']> {
  requiredRow(
    (await sql<{ id: string }>`select id from brand where id=${id} for update`.execute(tx)).rows[0],
  );
  const before = await getBrand(tx, id);
  requireVersion(before.version, expected);
  if (before.status !== 'active') throw new DomainError('InvalidStateTransition');
  const nextMedia = input.mediaAssetId === undefined ? before.mediaAssetId : input.mediaAssetId;
  await sql`update brand set
    name=${input.name?.trim() ?? before.name},
    description=${input.description === undefined ? before.description : input.description},
    media_asset_id=${nextMedia},version=version+1,updated_at=now(),
    updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode}
    where id=${id}`.execute(tx);
  if (before.mediaAssetId !== nextMedia) {
    if (before.mediaAssetId)
      await sql`select release_media_retention_hold(${before.mediaAssetId}::uuid,'brand_logo',${id}::uuid)`.execute(
        tx,
      );
    if (nextMedia)
      await sql`insert into media_retention_hold(id,asset_id,owner_type,owner_id,reason_code)
        values(${randomUUID()},${nextMedia},'brand_logo',${id},'brand.logo.active')
        on conflict(asset_id,owner_type,owner_id) do nothing`.execute(tx);
  }
  const after = await getBrand(tx, id);
  await audit(tx, actor, 'catalog.brand.update', 'Brand', id, Object.keys(input));
  await appendEvent(tx, actor, 'taxonomy.brand.changed.v1', 'Brand', id, after.version, {
    brandId: id,
    brandVersion: after.version,
    changedFieldCodes: Object.keys(input),
  });
  return after;
}
export async function archiveBrand(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<Schemas['BrandAdmin']> {
  requiredRow(
    (await sql<{ id: string }>`select id from brand where id=${id} for update`.execute(tx)).rows[0],
  );
  const before = await getBrand(tx, id);
  requireVersion(before.version, expected);
  if (before.status !== 'active') throw new DomainError('InvalidStateTransition');
  await sql`update brand set status='archived',archived_at=now(),version=version+1,
    updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode} where id=${id}`.execute(
    tx,
  );
  const after = await getBrand(tx, id);
  await audit(tx, actor, 'catalog.brand.archive', 'Brand', id, ['status'], reason);
  await appendEvent(tx, actor, 'taxonomy.brand.changed.v1', 'Brand', id, after.version, {
    brandId: id,
    brandVersion: after.version,
    changedFieldCodes: ['status'],
  });
  return after;
}
export async function restoreBrand(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<Schemas['BrandAdmin']> {
  requiredRow(
    (await sql<{ id: string }>`select id from brand where id=${id} for update`.execute(tx)).rows[0],
  );
  const before = await getBrand(tx, id);
  requireVersion(before.version, expected);
  if (before.status !== 'archived') throw new DomainError('InvalidStateTransition');
  await sql`update brand set status='active',archived_at=null,version=version+1,
    updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode} where id=${id}`.execute(
    tx,
  );
  const after = await getBrand(tx, id);
  await audit(tx, actor, 'catalog.brand.restore', 'Brand', id, ['status'], reason);
  await appendEvent(tx, actor, 'taxonomy.brand.changed.v1', 'Brand', id, after.version, {
    brandId: id,
    brandVersion: after.version,
    changedFieldCodes: ['status'],
  });
  return after;
}
export async function deleteBrand(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<{ deleted: true }> {
  const before = await getBrand(tx, id);
  requireVersion(before.version, expected);
  if (before.status !== 'archived') throw new DomainError('InvalidStateTransition');
  const referenced = requiredRow(
    (
      await sql<{ value: boolean }>`select (
        exists(select 1 from product where brand_id=${id}) or
        exists(select 1 from route_claim where brand_id=${id}) or
        exists(select 1 from product_collection_brand where brand_id=${id}) or
        exists(select 1 from home_section_brand where brand_id=${id})
      ) value`.execute(tx)
    ).rows[0],
  ).value;
  if (referenced) throw new DomainError('Conflict', { reasonCode: 'BrandReferenced' });
  if (before.mediaAssetId)
    await sql`select release_media_retention_hold(${before.mediaAssetId}::uuid,'brand_logo',${id}::uuid)`.execute(
      tx,
    );
  await sql`delete from brand where id=${id} and status='archived'`.execute(tx);
  await audit(tx, actor, 'catalog.brand.delete', 'Brand', id, ['deleted'], reason);
  return { deleted: true };
}

export async function createCategory(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['CategoryCreate'],
): Promise<Schemas['CategoryAdmin']> {
  requireVersion(await structureVersion(tx, true), input.expectedStructureVersion);
  if (input.parentId) {
    const parent = await getCategory(tx, input.parentId);
    if (parent.status !== 'active') throw new DomainError('Conflict');
    if (parent.parentId !== null)
      throw new DomainError('ValidationError', { reasonCode: 'CategoryDepthExceeded' });
  }
  if (input.mediaAssetId) await requireReady(tx, input.mediaAssetId);
  const id = randomUUID();
  const position = (
    await sql<{
      n: number;
    }>`select coalesce(max(position)+1,0)::int as n from category where parent_id is not distinct from ${input.parentId ?? null}::uuid`.execute(
      tx,
    )
  ).rows[0]!.n;
  await sql`insert into category(id,name,description,parent_id,position,status,sale_channel_policy,media_asset_id,created_by,updated_by) values(${id},${input.name.trim()},${input.description ?? null},${input.parentId ?? null},${position},'draft',${input.saleChannelPolicy ?? 'inherit'},${input.mediaAssetId ?? null},${actor.principalId},${actor.principalId})`.execute(
    tx,
  );
  if (input.mediaAssetId) {
    await sql`insert into media_retention_hold(id,asset_id,owner_type,owner_id,reason_code)
      values(${randomUUID()},${input.mediaAssetId},'category_image',${id},'category.image.active')`.execute(
      tx,
    );
  }
  await sql`update taxonomy_structure set version=version+1,updated_at=now() where scope_code='public'`.execute(
    tx,
  );
  await audit(tx, actor, 'catalog.category.create', 'Category', id, [
    'name',
    'parent',
    'saleChannelPolicy',
  ]);
  return getCategory(tx, id);
}
// Image-only changes affect category media, not product search/commercial facts.
// The taxonomy event still invalidates category consumers after the commit.
export function categoryPatchRequiresProductRefresh(input: Schemas['CategoryPatch']): boolean {
  return Object.keys(input).some((field) => field !== 'mediaAssetId');
}

export async function updateCategory(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['CategoryPatch'],
): Promise<Schemas['CategoryAdmin']> {
  await structureVersion(tx, true);
  const before = await getCategory(tx, id);
  requireVersion(before.version, expected);
  if (before.status === 'archived') throw new DomainError('InvalidStateTransition');
  const nextMedia = input.mediaAssetId === undefined ? before.mediaAssetId : input.mediaAssetId;
  if (nextMedia && nextMedia !== before.mediaAssetId) await requireReady(tx, nextMedia);
  await sql`update category set media_asset_id=${nextMedia},name=${input.name?.trim() ?? before.name},description=${input.description === undefined ? before.description : input.description},sale_channel_policy=${input.saleChannelPolicy ?? before.saleChannelPolicy},version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode} where id=${id}`.execute(
    tx,
  );
  if (before.mediaAssetId !== nextMedia) {
    if (before.mediaAssetId)
      await sql`select release_media_retention_hold(${before.mediaAssetId}::uuid,'category_image',${id}::uuid)`.execute(
        tx,
      );
    if (nextMedia)
      await sql`insert into media_retention_hold(id,asset_id,owner_type,owner_id,reason_code)
        values(${randomUUID()},${nextMedia},'category_image',${id},'category.image.active')
        on conflict(asset_id,owner_type,owner_id) do nothing`.execute(tx);
  }
  const after = await getCategory(tx, id);
  await audit(tx, actor, 'catalog.category.update', 'Category', id, Object.keys(input));
  await appendEvent(tx, actor, 'taxonomy.category.changed.v1', 'Category', id, after.version, {
    categoryId: id,
    categoryVersion: after.version,
    structureVersion: after.structureVersion,
    changedFieldCodes: Object.keys(input),
  });
  return after;
}
export async function activateCategory(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<Schemas['CategoryAdmin']> {
  await structureVersion(tx, true);
  const before = await getCategory(tx, id);
  requireVersion(before.version, expected);
  if (!['draft', 'archived'].includes(before.status))
    throw new DomainError('InvalidStateTransition');
  if (before.parentId && (await getCategory(tx, before.parentId)).status !== 'active')
    throw new DomainError('Conflict', { reasonCode: 'CategoryParentInactive' });
  const restoring = before.status === 'archived';
  await sql`update category set status='active',archived_at=null,version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode} where id=${id}`.execute(
    tx,
  );
  const after = await getCategory(tx, id);
  await audit(
    tx,
    actor,
    restoring ? 'catalog.category.restore' : 'catalog.category.activate',
    'Category',
    id,
    ['status'],
    reason,
  );
  await appendEvent(tx, actor, 'taxonomy.category.changed.v1', 'Category', id, after.version, {
    categoryId: id,
    categoryVersion: after.version,
    structureVersion: after.structureVersion,
    changedFieldCodes: ['status'],
  });
  return after;
}
export async function archiveCategory(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<Schemas['CategoryAdmin']> {
  await structureVersion(tx, true);
  const before = await getCategory(tx, id);
  requireVersion(before.version, expected);
  if (before.status !== 'active') throw new DomainError('InvalidStateTransition');
  const subtree = (
    await sql<{ id: string; status: string; depth: number }>`with recursive tree as (
      select id,parent_id,status,0 depth from category where id=${id}
      union all
      select c.id,c.parent_id,c.status,t.depth+1 from category c join tree t on c.parent_id=t.id
    )
    select c.id,c.status,t.depth from category c join tree t on t.id=c.id
    order by t.depth desc,c.id for update of c`.execute(tx)
  ).rows;
  const activeIds = subtree.filter((row) => row.status === 'active').map((row) => row.id);
  if (!activeIds.includes(id)) throw new DomainError('InvalidStateTransition');
  const archived = (
    await sql<{ id: string; version: string }>`update category
      set status='archived',archived_at=now(),version=version+1,updated_at=now(),
        updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode}
      where id in (${sql.join(activeIds)}) and status='active'
      returning id,version::text`.execute(tx)
  ).rows;
  await sql`update taxonomy_structure set version=version+1,updated_at=now() where scope_code='public'`.execute(
    tx,
  );
  const after = await getCategory(tx, id);
  for (const row of archived) {
    await audit(tx, actor, 'catalog.category.archive', 'Category', row.id, ['status'], reason);
    await appendEvent(tx, actor, 'taxonomy.category.changed.v1', 'Category', row.id, row.version, {
      categoryId: row.id,
      categoryVersion: row.version,
      structureVersion: after.structureVersion,
      changedFieldCodes: ['status'],
    });
  }
  return after;
}

export async function deleteCategory(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<{ deleted: true }> {
  const before = await getCategory(tx, id);
  requireVersion(before.version, expected);
  if (before.status !== 'archived') throw new DomainError('InvalidStateTransition');
  const subtree = (
    await sql<{ id: string; status: string; depth: number }>`with recursive tree as (
      select id,parent_id,status,0 depth from category where id=${id}
      union all
      select c.id,c.parent_id,c.status,t.depth+1 from category c join tree t on c.parent_id=t.id
    )
    select c.id,c.status,t.depth from category c join tree t on t.id=c.id
    order by t.depth desc,c.id for update of c`.execute(tx)
  ).rows;
  if (subtree.some((row) => row.status !== 'archived'))
    throw new DomainError('Conflict', { reasonCode: 'CategorySubtreeNotArchived' });
  const ids = subtree.map((row) => row.id);
  const externallyReferenced = requiredRow(
    (
      await sql<{ value: boolean }>`select (
        exists(select 1 from product_category where category_id in (${sql.join(ids)})) or
        exists(select 1 from product_collection_category where category_id in (${sql.join(ids)})) or
        exists(select 1 from home_section_category where category_id in (${sql.join(ids)}))
      ) value`.execute(tx)
    ).rows[0],
  ).value;
  if (externallyReferenced) throw new DomainError('Conflict', { reasonCode: 'CategoryReferenced' });
  const ownedRoutes = (
    await sql<{
      id: string;
    }>`select id from route_claim where category_id in (${sql.join(ids)}) for update`.execute(tx)
  ).rows.map((row) => row.id);
  if (ownedRoutes.length) {
    const aliases = (
      await sql<{
        id: string;
      }>`select id from route_claim where target_route_id in (${sql.join(ownedRoutes)}) for update`.execute(
        tx,
      )
    ).rows.map((row) => row.id);
    const routeIds = [...ownedRoutes, ...aliases];
    const persistentRouteReference = requiredRow(
      (
        await sql<{ value: boolean }>`select (
          exists(select 1 from route_history where route_id in (${sql.join(routeIds)})) or
          exists(select 1 from search_document where route_id in (${sql.join(routeIds)}))
        ) value`.execute(tx)
      ).rows[0],
    ).value;
    if (persistentRouteReference)
      throw new DomainError('Conflict', { reasonCode: 'CategoryRouteHistoryPreserved' });
    await sql`delete from seo_metadata where route_id in (${sql.join(routeIds)})`.execute(tx);
    if (aliases.length)
      await sql`delete from route_claim where id in (${sql.join(aliases)})`.execute(tx);
    await sql`delete from route_claim where id in (${sql.join(ownedRoutes)})`.execute(tx);
  }
  for (const row of subtree) {
    await sql`delete from category where id=${row.id} and status='archived'`.execute(tx);
    await audit(tx, actor, 'catalog.category.delete', 'Category', row.id, ['deleted'], reason);
  }
  await sql`update taxonomy_structure set version=version+1,updated_at=now() where scope_code='public'`.execute(
    tx,
  );
  return { deleted: true };
}

export async function moveCategory(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['CategoryMove'],
): Promise<Schemas['CategoryAdmin']> {
  requireVersion(await structureVersion(tx, true), input.expectedStructureVersion);
  const before = await getCategory(tx, id);
  requireVersion(before.version, expected);
  if (before.status === 'archived') throw new DomainError('InvalidStateTransition');
  if (input.parentId) {
    const ancestors = (
      await sql<{
        id: string;
      }>`with recursive parents as (select id,parent_id from category where id=${input.parentId}
      union all select c.id,c.parent_id from category c join parents p on c.id=p.parent_id) select id from parents`.execute(
        tx,
      )
    ).rows;
    if (ancestors.some((r) => r.id === id))
      throw new DomainError('Conflict', { reasonCode: 'CategoryCycle' });
    const parent = await getCategory(tx, input.parentId);
    if (parent.status !== 'active') throw new DomainError('Conflict');
    if (parent.parentId !== null)
      throw new DomainError('ValidationError', { reasonCode: 'CategoryDepthExceeded' });
    const children = await sql<{
      id: string;
    }>`select id from category where parent_id=${id} limit 1`.execute(tx);
    if (children.rows.length)
      throw new DomainError('ValidationError', {
        reasonCode: 'CategoryWithChildrenCannotBecomeSubcategory',
      });
  }
  const siblings = async (parent: string | null) =>
    (
      await sql<{
        id: string;
      }>`select id from category where parent_id is not distinct from ${parent}::uuid`.execute(tx)
    ).rows.map((r) => r.id);
  const old = (await siblings(before.parentId)).filter((v) => v !== id),
    next = [...(await siblings(input.parentId)).filter((v) => v !== id), id];
  const matches = (a: string[], b: string[]) =>
    a.length === b.length && new Set(b).size === b.length && a.every((v) => b.includes(v));
  if (before.parentId === input.parentId) {
    if (!matches(next, input.newSiblingIds) || input.oldSiblingIds.length)
      throw new DomainError('ValidationError');
  } else if (!matches(old, input.oldSiblingIds) || !matches(next, input.newSiblingIds))
    throw new DomainError('ValidationError');
  await sql`update category set parent_id=${input.parentId} where id=${id}`.execute(tx);
  for (const list of [input.oldSiblingIds, input.newSiblingIds])
    for (let i = 0; i < list.length; i++)
      await sql`update category set position=${i},version=version+1,updated_at=now(),updated_by=${actor.principalId},
        updated_by_service_code=${actor.serviceCode} where id=${list[i]}`.execute(tx);
  await sql`update taxonomy_structure set version=version+1,updated_at=now() where scope_code='public'`.execute(
    tx,
  );
  const after = await getCategory(tx, id);
  await audit(
    tx,
    actor,
    'catalog.category.move',
    'Category',
    id,
    ['parent', 'order'],
    input.reason,
  );
  await appendEvent(tx, actor, 'taxonomy.category.changed.v1', 'Category', id, after.version, {
    categoryId: id,
    categoryVersion: after.version,
    structureVersion: after.structureVersion,
    changedFieldCodes: ['parent', 'order'],
  });
  return after;
}
export async function categoryFacts(
  tx: TransactionContext,
  ids: string[],
): Promise<Schemas['CategoryAdmin'][]> {
  return Promise.all(ids.map((id) => getCategory(tx, id)));
}
export async function provisionTaxonomy(tx: TransactionContext): Promise<void> {
  await sql`insert into taxonomy_structure(id,scope_code) values(${randomUUID()},'public') on conflict(scope_code) do nothing`.execute(
    tx,
  );
}
export async function brandSummaries(
  tx: TransactionContext,
  ids: string[],
): Promise<Array<{ id: string; name: string }>> {
  return ids.length
    ? (
        await sql<{
          id: string;
          name: string;
        }>`select id,name from brand where id in (${sql.join(ids)})`.execute(tx)
      ).rows
    : [];
}

export async function activeBrandSummaries(
  tx: TransactionContext,
  ids: readonly string[],
): Promise<Array<{ id: string; name: string }>> {
  const unique = [...new Set(ids)];
  return unique.length
    ? (
        await sql<{
          id: string;
          name: string;
        }>`select id,name from brand where status='active' and id in (${sql.join(unique)})`.execute(
          tx,
        )
      ).rows
    : [];
}

export async function activeCategorySummaries(
  tx: TransactionContext,
  ids: readonly string[],
): Promise<Array<{ id: string; name: string; parentId: string | null }>> {
  const unique = [...new Set(ids)];
  return unique.length
    ? (
        await sql<{
          id: string;
          name: string;
          parentId: string | null;
        }>`select id,name,parent_id as "parentId" from category
          where status='active' and id in (${sql.join(unique)})`.execute(tx)
      ).rows
    : [];
}
export async function ancestors(
  tx: TransactionContext,
  id: string,
): Promise<Array<{ id: string; name: string }>> {
  const rows = (
    await sql<{ id: string; name: string; status: string; depth: number }>`with recursive path as (
    select id,name,status,parent_id,0 depth from category where id=${id}
    union all select c.id,c.name,c.status,c.parent_id,p.depth+1 from category c join path p on c.id=p.parent_id where p.depth<100)
    select id,name,status,depth from path order by depth desc`.execute(tx)
  ).rows;
  if (rows.some((r) => r.status !== 'active' || r.depth >= 100))
    throw new DomainError('ResourceNotFound');
  return rows.map(({ id, name }) => ({ id, name }));
}
export async function descendants(tx: TransactionContext, id: string): Promise<string[]> {
  return (
    await sql<{
      id: string;
    }>`with recursive tree as (select id from category where id=${id} union select c.id from category c join tree t on c.parent_id=t.id)
    select id from tree order by id`.execute(tx)
  ).rows.map((r) => r.id);
}
export async function activeBrands(
  tx: TransactionContext,
): Promise<Array<{ id: string; name: string; mediaAssetId: string | null }>> {
  const rows = (
    await sql<{
      id: string;
      name: string;
      mediaAssetId: string | null;
    }>`select id,name,media_asset_id as "mediaAssetId" from brand where status='active' order by name,id limit 501`.execute(
      tx,
    )
  ).rows;
  if (rows.length > 500) throw new DomainError('ServiceUnavailable');
  return rows;
}

export async function activeCategories(
  tx: TransactionContext,
): Promise<
  Array<{ id: string; name: string; parentId: string | null; mediaAssetId: string | null }>
> {
  const rows = (
    await sql<{
      id: string;
      name: string;
      parentId: string | null;
      mediaAssetId: string | null;
    }>`select id,name,parent_id as "parentId",media_asset_id as "mediaAssetId" from category where status='active' order by position,id limit 501`.execute(
      tx,
    )
  ).rows;
  if (rows.length > 500) throw new DomainError('ServiceUnavailable');
  return rows;
}
import type { CursorPosition } from '../../foundation/cursor.js';
export async function adminTaxonomyIds(
  tx: TransactionContext,
  kind: 'brand' | 'category',
  search: string,
  limit: number,
  position: CursorPosition | null,
  categoryKind: 'all' | 'root' | 'subcategory' = 'all',
) {
  return (
    await sql<{
      id: string;
      sort: string;
    }>`select id,name sort from ${sql.table(kind)}
      where name ilike ${'%' + search + '%'}
      ${kind === 'category' && categoryKind === 'root' ? sql`and parent_id is null` : sql``}
      ${kind === 'category' && categoryKind === 'subcategory' ? sql`and parent_id is not null` : sql``}
      ${position ? sql`and (name,id)>(${position.sort},${position.id}::uuid)` : sql``}
      order by name,id limit ${limit + 1}`.execute(tx)
  ).rows;
}
