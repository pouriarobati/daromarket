import { randomUUID } from 'node:crypto';
import {
  HOMEPAGE_COMPOSITION_POLICY,
  homepageCompositionExcess,
  homepageCompositionUsage,
  homepageSectionRequestedLimit,
} from '@daromarket/api-contracts';
import { sql } from 'kysely';
import { audit, type Schemas } from '../../foundation/records.js';
import { DomainError, requiredRow, requireVersion } from '../../foundation/domain-error.js';
import {
  writeTransaction,
  type Actor,
  type Database,
  type TransactionContext,
} from '../../foundation/transaction.js';
import type { CursorPosition } from '../../foundation/cursor.js';
import { normalizePersian, SEARCH_NORMALIZATION_VERSION } from '../search/application.js';
import { createNotification } from '../notification/application.js';
import { retireMedia } from '../media/application.js';

type CollectionStatus = 'draft' | 'active' | 'archived';
type ContentStatus = 'draft' | 'active' | 'archived';

interface CollectionRow {
  id: string;
  version: string;
  admin_name: string;
  display_name: string | null;
  status: CollectionStatus;
  sort_mode: Schemas['ProductCollectionAdmin']['sortMode'];
  min_discount_percent: number | null;
  max_discount_percent: number | null;
  include_descendant_categories: boolean;
  background_type: Schemas['ProductCollectionAdmin']['backgroundType'];
  background_color: string | null;
  gradient_from: string | null;
  gradient_to: string | null;
  gradient_angle: number;
  lead_media_asset_id: string | null;
  created_at: Date;
  updated_at: Date;
}

interface BannerRow {
  mobile_media_asset_id: string | null;
  id: string;
  version: string;
  admin_name: string;
  title: string | null;
  media_asset_id: string | null;
  alt_text: string;
  target_mode: 'link' | 'dynamic';
  target_path: string | null;
  open_in_new_tab: boolean;
  dynamic_target_type:
    'product_collection' | 'brand' | 'category' | 'subcategory' | 'product' | null;
  dynamic_target_id: string | null;
  ratio: Schemas['MerchandisingBannerAdmin']['ratio'];
  status: ContentStatus;
  created_at: Date;
  updated_at: Date;
}

interface BannerListRow {
  id: string;
  version: string;
  admin_name: string;
  display_name: string | null;
  status: ContentStatus;
  created_at: Date;
  updated_at: Date;
}

interface LandingRow {
  id: string;
  version: string;
  admin_name: string;
  display_name: string | null;
  display_style: Schemas['MerchandisingLandingAdmin']['displayStyle'];
  background_type: Schemas['MerchandisingLandingAdmin']['backgroundType'];
  background_color: string | null;
  gradient_from: string | null;
  gradient_to: string | null;
  gradient_angle: number;
  status: ContentStatus;
  created_at: Date;
  updated_at: Date;
}

type LandingItemVisualRow = {
  background_type: Schemas['LandingItemBackground']['backgroundType'];
  background_color: string | null;
  gradient_from: string | null;
  gradient_to: string | null;
  gradient_angle: number;
};

const DEFAULT_LANDING_ITEM_BACKGROUND: Schemas['LandingItemBackground'] = {
  backgroundType: 'none',
  backgroundColor: null,
  gradientFrom: null,
  gradientTo: null,
  gradientAngle: 135,
};

function landingItemBackground(row: LandingItemVisualRow): Schemas['LandingItemBackground'] {
  return {
    backgroundType: row.background_type,
    backgroundColor: row.background_color,
    gradientFrom: row.gradient_from,
    gradientTo: row.gradient_to,
    gradientAngle: row.gradient_angle,
  };
}

async function collectionSelectionIds(
  tx: TransactionContext,
  collectionId: string,
): Promise<{
  productIds: string[];
  brandIds: string[];
  categoryIds: string[];
  collectionIds: string[];
  searchQueries: string[];
}> {
  const products = (
    await sql<{ id: string }>`select product_id as id from product_collection_product
      where collection_id=${collectionId} order by position`.execute(tx)
  ).rows.map((row) => row.id);
  const brands = (
    await sql<{ id: string }>`select brand_id as id from product_collection_brand
      where collection_id=${collectionId} order by brand_id`.execute(tx)
  ).rows.map((row) => row.id);
  const categories = (
    await sql<{ id: string }>`select category_id as id from product_collection_category
      where collection_id=${collectionId} order by category_id`.execute(tx)
  ).rows.map((row) => row.id);
  const collections = (
    await sql<{ id: string }>`select source_collection_id as id from product_collection_collection
      where collection_id=${collectionId} order by source_collection_id`.execute(tx)
  ).rows.map((row) => row.id);
  const searches = (
    await sql<{ query: string }>`select query_text as query from product_collection_search_query
      where collection_id=${collectionId} order by normalized_query`.execute(tx)
  ).rows.map((row) => row.query);
  return {
    productIds: products,
    brandIds: brands,
    categoryIds: categories,
    collectionIds: collections,
    searchQueries: searches,
  };
}

async function collectionRow(
  tx: TransactionContext,
  id: string,
  lock = false,
): Promise<CollectionRow> {
  return requiredRow(
    (
      await sql<CollectionRow>`select id,version::text,admin_name,display_name,status,sort_mode,
        min_discount_percent,max_discount_percent,include_descendant_categories,background_type,background_color,gradient_from,gradient_to,gradient_angle,lead_media_asset_id,created_at,updated_at
        from product_collection where id=${id} ${lock ? sql`for update` : sql``}`.execute(tx)
    ).rows[0],
  );
}

export async function getCollection(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['ProductCollectionAdmin']> {
  const row = await collectionRow(tx, id);
  const selected = await collectionSelectionIds(tx, id);
  return {
    id: row.id,
    version: row.version,
    adminName: row.admin_name,
    displayName: row.display_name,
    status: row.status,
    sortMode: row.sort_mode,
    minDiscountPercent: row.min_discount_percent,
    maxDiscountPercent: row.max_discount_percent,
    includeDescendantCategories: row.include_descendant_categories,
    backgroundType: row.background_type,
    backgroundColor: row.background_color,
    gradientFrom: row.gradient_from,
    gradientTo: row.gradient_to,
    gradientAngle: row.gradient_angle,
    leadMediaAssetId: row.lead_media_asset_id,
    ...selected,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export type CollectionPresentation = Pick<
  Schemas['ProductCollectionAdmin'],
  | 'id'
  | 'status'
  | 'displayName'
  | 'backgroundType'
  | 'backgroundColor'
  | 'gradientFrom'
  | 'gradientTo'
  | 'gradientAngle'
  | 'leadMediaAssetId'
>;

export async function collectionPresentations(
  tx: TransactionContext,
  ids: readonly string[],
): Promise<Map<string, CollectionPresentation>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const rows = (
    await sql<CollectionRow>`select id,version::text,admin_name,display_name,status,sort_mode,
      min_discount_percent,max_discount_percent,include_descendant_categories,background_type,
      background_color,gradient_from,gradient_to,gradient_angle,lead_media_asset_id,created_at,updated_at
      from product_collection where id in (${sql.join(unique)})`.execute(tx)
  ).rows;
  return new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        status: row.status,
        displayName: row.display_name,
        backgroundType: row.background_type,
        backgroundColor: row.background_color,
        gradientFrom: row.gradient_from,
        gradientTo: row.gradient_to,
        gradientAngle: row.gradient_angle,
        leadMediaAssetId: row.lead_media_asset_id,
      },
    ]),
  );
}

function validateDiscountRange(
  min: number | null | undefined,
  max: number | null | undefined,
): void {
  if (min !== null && min !== undefined && max !== null && max !== undefined && min > max)
    throw new DomainError('ValidationError');
}

function collectionSearchRules(values: readonly string[]) {
  const rules = values.map((raw) => {
    if ([...raw].length > 200) throw new DomainError('ValidationError');
    const queryText = raw.trim();
    const normalized = normalizePersian(queryText);
    if (!normalized.primary) throw new DomainError('ValidationError');
    return {
      queryText,
      normalizedQuery: normalized.primary,
      alternateQuery: normalized.alternate,
      titlePrefixPattern: normalized.primary.replace(/[!%_]/g, (value) => '!' + value) + '%',
      normalizationVersion: SEARCH_NORMALIZATION_VERSION,
    };
  });
  if (new Set(rules.map((rule) => rule.normalizedQuery)).size !== rules.length)
    throw new DomainError('ValidationError', { reasonCode: 'DuplicateSearchQuery' });
  return rules;
}

async function requireSourceCollections(
  tx: TransactionContext,
  values: readonly string[],
  activeRequired: boolean,
): Promise<void> {
  if (!values.length) return;
  const rows = (
    await sql<{ id: string; status: CollectionStatus }>`select id,status from product_collection
      where id in (${sql.join(values)}) for share`.execute(tx)
  ).rows;
  if (new Set(rows.map((row) => row.id)).size !== new Set(values).size)
    throw new DomainError('ResourceNotFound');
  if (rows.some((row) => row.status === 'archived')) throw new DomainError('ResourceNotFound');
  if (activeRequired && rows.some((row) => row.status !== 'active'))
    throw new DomainError('Conflict', { reasonCode: 'InactiveCollectionSource' });
}

async function validateCollectionGraph(
  tx: TransactionContext,
  id: string,
  sourceIds: readonly string[],
): Promise<void> {
  if (!sourceIds.length) return;
  await sql`lock table product_collection_collection in share row exclusive mode`.execute(tx);
  const seeds = sql.join(
    sourceIds.map((sourceId) => sql`(${sourceId}::uuid)`),
    sql`,`,
  );
  const state = requiredRow(
    (
      await sql<{ cycle: boolean; graph_cycle: boolean; too_deep: boolean }>`
        with recursive walk(node,depth,path) as (
          select seed.id,1,array[seed.id]::uuid[]
          from (values ${seeds}) seed(id)
          union all
          select edge.source_collection_id,walk.depth+1,walk.path||edge.source_collection_id
          from walk
          join product_collection_collection edge on edge.collection_id=walk.node
          where walk.depth<8 and not edge.source_collection_id=any(walk.path)
        )
        select
          exists(select 1 from walk where node=${id}) cycle,
          exists(
            select 1 from walk
            join product_collection_collection edge on edge.collection_id=walk.node
            where edge.source_collection_id=any(walk.path)
          ) graph_cycle,
          exists(
            select 1 from walk
            join product_collection_collection edge on edge.collection_id=walk.node
            where walk.depth>=8 and not edge.source_collection_id=any(walk.path)
          ) too_deep
      `.execute(tx)
    ).rows[0],
  );
  if (state.cycle || state.graph_cycle)
    throw new DomainError('ValidationError', { reasonCode: 'CollectionCycle' });
  if (state.too_deep)
    throw new DomainError('ValidationError', { reasonCode: 'CollectionNestingDepthExceeded' });
}

async function referencedByPublishedHome(
  tx: TransactionContext,
  kind: 'collection' | 'banner' | 'bannerList' | 'landing',
  id: string,
): Promise<boolean> {
  const row =
    kind === 'collection'
      ? (
          await sql<{ value: boolean }>`select exists(
            select 1 from home_template t
            join home_section s on s.revision_id=t.published_revision_id
            where t.code='homepage' and s.product_collection_id=${id}
          ) value`.execute(tx)
        ).rows[0]
      : kind === 'bannerList'
        ? (
            await sql<{ value: boolean }>`select exists(
              select 1 from home_template t
              join home_section s on s.revision_id=t.published_revision_id
              where t.code='homepage' and s.banner_list_id=${id}
            ) value`.execute(tx)
          ).rows[0]
        : kind === 'banner'
          ? (
              await sql<{ value: boolean }>`select exists(
                select 1 from home_template t
                join home_section s on s.revision_id=t.published_revision_id
                left join home_section_banner direct_ref on direct_ref.section_id=s.id
                left join merchandising_banner_list_banner list_ref
                  on list_ref.banner_list_id=s.banner_list_id
                where t.code='homepage'
                  and (direct_ref.banner_id=${id} or list_ref.banner_id=${id})
              ) value`.execute(tx)
            ).rows[0]
          : (
              await sql<{ value: boolean }>`select exists(
                select 1 from home_template t
                join home_section s on s.revision_id=t.published_revision_id
                join home_section_landing r on r.section_id=s.id
                where t.code='homepage' and r.landing_id=${id}
              ) value`.execute(tx)
            ).rows[0];
  return row?.value ?? false;
}

async function lockPublishedHomeForDeletion(tx: TransactionContext): Promise<void> {
  // Serialize deletion with homepage publication, so the reference guard
  // cannot pass just before another transaction publishes this resource.
  await sql`select id from home_template where code='homepage' for update`.execute(tx);
}

async function replaceMediaHold(
  tx: TransactionContext,
  ownerType:
    | 'merchandising_banner'
    | 'merchandising_banner_mobile'
    | 'merchandising_landing'
    | 'merchandising_landing_item'
    | 'product_collection',
  ownerId: string,
  before: string | null,
  after: string | null,
): Promise<void> {
  if (before === after) return;
  if (before)
    await sql`select release_media_retention_hold(${before}::uuid,${ownerType},${ownerId}::uuid)`.execute(
      tx,
    );
  if (after)
    await sql`insert into media_retention_hold(id,asset_id,owner_type,owner_id,reason_code)
      values(${randomUUID()},${after},${ownerType},${ownerId},'merchandising.active_reference')
      on conflict(asset_id,owner_type,owner_id) do nothing`.execute(tx);
}

/**
 * A media asset is not owned by a banner/collection: the same asset may be used
 * by another surface. Queue object deletion only after the final live reference
 * has disappeared. The existing fenced media worker confirms object absence.
 */
async function retireUnreferencedMedia(
  tx: TransactionContext,
  actor: Actor,
  assetId: string | null,
): Promise<void> {
  if (!assetId) return;
  const referenced = (
    await sql<{ in_use: boolean }>`select (
      exists(select 1 from media_retention_hold where asset_id=${assetId}) or
      exists(select 1 from product_media where media_asset_id=${assetId}) or
      exists(select 1 from brand where media_asset_id=${assetId}) or
      exists(select 1 from category where media_asset_id=${assetId}) or
      exists(select 1 from merchandising_banner where media_asset_id=${assetId} or mobile_media_asset_id=${assetId}) or
      exists(select 1 from merchandising_landing where media_asset_id=${assetId}) or
      exists(select 1 from merchandising_landing_item where media_asset_id=${assetId}) or
      exists(select 1 from product_collection where lead_media_asset_id=${assetId}) or
      exists(select 1 from shipping_method where icon_media_asset_id=${assetId}) or
      exists(select 1 from content_article where
        featured_media_asset_id=${assetId} or og_media_asset_id=${assetId})
    ) in_use`.execute(tx)
  ).rows[0]?.in_use;
  if (referenced) return;
  const asset = (
    await sql<{ version: string; state: string }>`select version::text,state from media_asset
      where id=${assetId} for update`.execute(tx)
  ).rows[0];
  if (!asset || asset.state === 'retiring' || asset.state === 'deleted') return;
  if (!['ready', 'failed', 'upload_pending'].includes(asset.state))
    throw new DomainError('RequestInProgress');
  await retireMedia(tx, actor, assetId, asset.version, 'Unreferenced merchandising media');
}

function validateCollectionVisual(
  type: Schemas['ProductCollectionAdmin']['backgroundType'],
  color: string | null,
  from: string | null,
  to: string | null,
): void {
  if (type === 'solid' && !color)
    throw new DomainError('ValidationError', { reasonCode: 'BackgroundColorRequired' });
  if ((type === 'linear_gradient' || type === 'radial_gradient') && (!from || !to))
    throw new DomainError('ValidationError', { reasonCode: 'GradientColorsRequired' });
}

export async function createCollection(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['ProductCollectionCreate'],
): Promise<Schemas['ProductCollectionAdmin']> {
  validateDiscountRange(input.minDiscountPercent, input.maxDiscountPercent);
  validateCollectionVisual(
    input.backgroundType ?? 'none',
    input.backgroundColor ?? null,
    input.gradientFrom ?? null,
    input.gradientTo ?? null,
  );
  if (input.leadMediaAssetId && !(await mediaReady(tx, input.leadMediaAssetId)))
    throw new DomainError('MediaNotReady');
  await requireProducts(tx, input.productIds);
  await requireBrands(tx, input.brandIds);
  await requireCategories(tx, input.categoryIds);
  await requireSourceCollections(tx, input.collectionIds, false);
  const searchRules = collectionSearchRules(input.searchQueries);
  const id = randomUUID();
  await sql`insert into product_collection(
    id,admin_name,display_name,sort_mode,min_discount_percent,max_discount_percent,
    include_descendant_categories,background_type,background_color,gradient_from,gradient_to,gradient_angle,lead_media_asset_id,created_by,updated_by
  ) values(
    ${id},${input.adminName.trim()},${input.displayName?.trim() || null},${input.sortMode ?? 'newest'},
    ${input.minDiscountPercent ?? null},${input.maxDiscountPercent ?? null},
    true,${input.backgroundType ?? 'none'},${input.backgroundColor ?? null},${input.gradientFrom ?? null},${input.gradientTo ?? null},${input.gradientAngle ?? 135},${input.leadMediaAssetId ?? null},${actor.principalId},${actor.principalId}
  )`.execute(tx);
  for (const [position, productId] of input.productIds.entries())
    await sql`insert into product_collection_product(collection_id,product_id,position,added_by)
      values(${id},${productId},${position},${actor.principalId})`.execute(tx);
  for (const brandId of input.brandIds)
    await sql`insert into product_collection_brand(collection_id,brand_id)
      values(${id},${brandId})`.execute(tx);
  for (const categoryId of input.categoryIds)
    await sql`insert into product_collection_category(collection_id,category_id)
      values(${id},${categoryId})`.execute(tx);
  await validateCollectionGraph(tx, id, input.collectionIds);
  for (const sourceCollectionId of input.collectionIds)
    await sql`insert into product_collection_collection(collection_id,source_collection_id)
      values(${id},${sourceCollectionId})`.execute(tx);
  for (const rule of searchRules)
    await sql`insert into product_collection_search_query(
      collection_id,query_text,normalized_query,alternate_query,title_prefix_pattern,normalization_version
    ) values(
      ${id},${rule.queryText},${rule.normalizedQuery},${rule.alternateQuery},
      ${rule.titlePrefixPattern},${rule.normalizationVersion}
    )`.execute(tx);
  await replaceMediaHold(tx, 'product_collection', id, null, input.leadMediaAssetId ?? null);
  await audit(tx, actor, 'merchandising.collection.create', 'ProductCollection', id, [
    'admin_name',
    'display_name',
    'sort_mode',
    'discount_range',
    'products',
    'brands',
    'categories',
    'collections',
    'search_queries',
  ]);
  return getCollection(tx, id);
}

export async function updateCollection(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['ProductCollectionPatch'],
): Promise<Schemas['ProductCollectionAdmin']> {
  const before = await collectionRow(tx, id, true);
  requireVersion(before.version, expected);
  if (before.status === 'archived') throw new DomainError('InvalidStateTransition');
  const min =
    input.minDiscountPercent === undefined ? before.min_discount_percent : input.minDiscountPercent;
  const max =
    input.maxDiscountPercent === undefined ? before.max_discount_percent : input.maxDiscountPercent;
  validateDiscountRange(min, max);
  const visualType = input.backgroundType ?? before.background_type,
    visualColor =
      input.backgroundColor === undefined ? before.background_color : input.backgroundColor,
    visualFrom = input.gradientFrom === undefined ? before.gradient_from : input.gradientFrom,
    visualTo = input.gradientTo === undefined ? before.gradient_to : input.gradientTo;
  validateCollectionVisual(visualType, visualColor, visualFrom, visualTo);
  if (input.leadMediaAssetId && !(await mediaReady(tx, input.leadMediaAssetId)))
    throw new DomainError('MediaNotReady');
  await sql`update product_collection set
    admin_name=${input.adminName?.trim() ?? before.admin_name},
    display_name=${input.displayName === undefined ? before.display_name : input.displayName?.trim() || null},
    sort_mode=${input.sortMode ?? before.sort_mode},
    min_discount_percent=${min ?? null},
    max_discount_percent=${max ?? null},
    include_descendant_categories=true,
    background_type=${input.backgroundType ?? before.background_type},
    background_color=${input.backgroundColor === undefined ? before.background_color : input.backgroundColor},
    gradient_from=${input.gradientFrom === undefined ? before.gradient_from : input.gradientFrom},
    gradient_to=${input.gradientTo === undefined ? before.gradient_to : input.gradientTo},
    gradient_angle=${input.gradientAngle ?? before.gradient_angle},
    lead_media_asset_id=${input.leadMediaAssetId === undefined ? before.lead_media_asset_id : input.leadMediaAssetId},
    version=version+1,updated_at=now(),updated_by=${actor.principalId}
    where id=${id}`.execute(tx);
  await replaceMediaHold(
    tx,
    'product_collection',
    id,
    before.lead_media_asset_id,
    input.leadMediaAssetId === undefined ? before.lead_media_asset_id : input.leadMediaAssetId,
  );
  await audit(
    tx,
    actor,
    'merchandising.collection.update',
    'ProductCollection',
    id,
    Object.keys(input),
  );
  const updated = await getCollection(tx, id);
  // The caller owns the transaction: a rejected selection rolls back both changes.
  return input.selection
    ? replaceCollectionSelection(tx, actor, id, updated.version, input.selection)
    : updated;
}

async function requireProducts(tx: TransactionContext, values: readonly string[]): Promise<void> {
  if (!values.length) return;
  const rows = (
    await sql<{ id: string }>`select id from product where id in (${sql.join(values)})`.execute(tx)
  ).rows;
  if (new Set(rows.map((row) => row.id)).size !== new Set(values).size)
    throw new DomainError('ResourceNotFound');
}
async function requireBrands(tx: TransactionContext, values: readonly string[]): Promise<void> {
  if (!values.length) return;
  const rows = (
    await sql<{ id: string }>`select id from brand where id in (${sql.join(values)})`.execute(tx)
  ).rows;
  if (new Set(rows.map((row) => row.id)).size !== new Set(values).size)
    throw new DomainError('ResourceNotFound');
}
async function requireCategories(tx: TransactionContext, values: readonly string[]): Promise<void> {
  if (!values.length) return;
  const rows = (
    await sql<{ id: string }>`select id from category where id in (${sql.join(values)})`.execute(tx)
  ).rows;
  if (new Set(rows.map((row) => row.id)).size !== new Set(values).size)
    throw new DomainError('ResourceNotFound');
}

export async function replaceCollectionSelection(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['ProductCollectionSelection'],
): Promise<Schemas['ProductCollectionAdmin']> {
  const before = await collectionRow(tx, id, true);
  requireVersion(before.version, expected);
  if (before.status === 'archived') throw new DomainError('InvalidStateTransition');
  await requireProducts(tx, input.productIds);
  await requireBrands(tx, input.brandIds);
  await requireCategories(tx, input.categoryIds);
  await requireSourceCollections(tx, input.collectionIds, before.status === 'active');
  const searchRules = collectionSearchRules(input.searchQueries);
  await validateCollectionGraph(tx, id, input.collectionIds);
  await sql`delete from product_collection_product where collection_id=${id}`.execute(tx);
  await sql`delete from product_collection_brand where collection_id=${id}`.execute(tx);
  await sql`delete from product_collection_category where collection_id=${id}`.execute(tx);
  await sql`delete from product_collection_collection where collection_id=${id}`.execute(tx);
  await sql`delete from product_collection_search_query where collection_id=${id}`.execute(tx);
  for (const [position, productId] of input.productIds.entries())
    await sql`insert into product_collection_product(collection_id,product_id,position,added_by)
      values(${id},${productId},${position},${actor.principalId})`.execute(tx);
  for (const brandId of input.brandIds)
    await sql`insert into product_collection_brand(collection_id,brand_id)
      values(${id},${brandId})`.execute(tx);
  for (const categoryId of input.categoryIds)
    await sql`insert into product_collection_category(collection_id,category_id)
      values(${id},${categoryId})`.execute(tx);
  for (const sourceCollectionId of input.collectionIds)
    await sql`insert into product_collection_collection(collection_id,source_collection_id)
      values(${id},${sourceCollectionId})`.execute(tx);
  for (const rule of searchRules)
    await sql`insert into product_collection_search_query(
      collection_id,query_text,normalized_query,alternate_query,title_prefix_pattern,normalization_version
    ) values(
      ${id},${rule.queryText},${rule.normalizedQuery},${rule.alternateQuery},
      ${rule.titlePrefixPattern},${rule.normalizationVersion}
    )`.execute(tx);
  await sql`update product_collection set version=version+1,updated_at=now(),updated_by=${actor.principalId}
    where id=${id}`.execute(tx);
  await audit(tx, actor, 'merchandising.collection.selection.replace', 'ProductCollection', id, [
    'products',
    'brands',
    'categories',
    'collections',
    'search_queries',
  ]);
  return getCollection(tx, id);
}

async function transitionCollection(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  target: 'active' | 'archived',
  reason: string,
): Promise<Schemas['ProductCollectionAdmin']> {
  const before = await collectionRow(tx, id, true);
  requireVersion(before.version, expected);
  if (
    (target === 'active' && before.status !== 'draft') ||
    (target === 'archived' && before.status === 'archived')
  )
    throw new DomainError('InvalidStateTransition');
  if (target === 'active') {
    const inactiveSource = (
      await sql<{ value: boolean }>`select exists(
        select 1 from product_collection_collection edge
        join product_collection source on source.id=edge.source_collection_id
        where edge.collection_id=${id} and source.status<>'active'
      ) value`.execute(tx)
    ).rows[0]?.value;
    if (inactiveSource)
      throw new DomainError('Conflict', { reasonCode: 'InactiveCollectionSource' });
  }
  if (target === 'archived' && (await referencedByPublishedHome(tx, 'collection', id)))
    throw new DomainError('Conflict', { reasonCode: 'PublishedHomeReference' });
  if (target === 'archived') {
    const collectionReference = (
      await sql<{ value: boolean }>`select exists(
        select 1 from product_collection_collection edge
        join product_collection owner on owner.id=edge.collection_id
        where edge.source_collection_id=${id} and owner.status<>'archived'
      ) value`.execute(tx)
    ).rows[0]?.value;
    if (collectionReference)
      throw new DomainError('Conflict', { reasonCode: 'CollectionSourceReference' });
  }
  await sql`update product_collection set status=${target},
    archived_at=case when ${target}='archived' then now() else null end,
    version=version+1,updated_at=now(),updated_by=${actor.principalId}
    where id=${id}`.execute(tx);
  await audit(
    tx,
    actor,
    'merchandising.collection.' + target,
    'ProductCollection',
    id,
    ['status'],
    reason,
  );
  return getCollection(tx, id);
}

export const activateCollection = (
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
) => transitionCollection(tx, actor, id, expected, 'active', reason);

export const archiveCollection = (
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
) => transitionCollection(tx, actor, id, expected, 'archived', reason);

export async function deleteCollection(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<{ deleted: true }> {
  const before = await collectionRow(tx, id, true);
  requireVersion(before.version, expected);
  await lockPublishedHomeForDeletion(tx);
  if (await referencedByPublishedHome(tx, 'collection', id))
    throw new DomainError('Conflict', { reasonCode: 'PublishedHomeReference' });
  const dependencies = (
    await sql<{ in_use: boolean }>`select (
      exists(select 1 from product_collection_collection edge
        join product_collection owner on owner.id=edge.collection_id
        where edge.source_collection_id=${id} and owner.status<>'archived') or
      exists(select 1 from merchandising_banner where
        target_mode='dynamic' and dynamic_target_type='product_collection' and dynamic_target_id=${id}) or
      exists(select 1 from merchandising_landing_item where
        target_type='product_collection' and target_id=${id})
    ) in_use`.execute(tx)
  ).rows[0]?.in_use;
  if (dependencies)
    throw new DomainError('Conflict', { reasonCode: 'CollectionReferencedByContent' });

  await sql`update home_template set version=version+1,updated_at=now()
    where id in (select r.template_id from home_template_revision r
      join home_section s on s.revision_id=r.id where s.product_collection_id=${id})`.execute(tx);
  await sql`delete from home_section where product_collection_id=${id}`.execute(tx);
  await sql`delete from product_collection_collection where source_collection_id=${id}`.execute(tx);
  await sql`delete from merchandising_rule_revision
    where scope_type='product_collection' and scope_id=${id}`.execute(tx);
  await sql`delete from product_collection where id=${id}`.execute(tx);
  await replaceMediaHold(tx, 'product_collection', id, before.lead_media_asset_id, null);
  await retireUnreferencedMedia(tx, actor, before.lead_media_asset_id);
  await audit(
    tx,
    actor,
    'merchandising.collection.delete',
    'ProductCollection',
    id,
    ['deleted'],
    reason,
  );
  return { deleted: true };
}

export async function collectionIds(
  tx: TransactionContext,
  search: string,
  limit: number,
  position: CursorPosition | null,
): Promise<Array<{ id: string; sort: string }>> {
  const query = '%' + search.trim().toLowerCase() + '%';
  const rows = (
    await sql<{ id: string; updated_at: Date }>`select id,updated_at from product_collection
      where (${search.trim()}='' or lower(admin_name) like ${query} or lower(coalesce(display_name,'')) like ${query})
      ${position ? sql`and (updated_at,id)<(${position.sort}::timestamptz,${position.id}::uuid)` : sql``}
      order by updated_at desc,id desc limit ${limit + 1}`.execute(tx)
  ).rows;
  return rows.map((row) => ({ id: row.id, sort: row.updated_at.toISOString() }));
}

const MAX_NESTED_COLLECTION_PRODUCTS = 5000;

async function resolveCollectionProductIdsInternal(
  tx: TransactionContext,
  id: string,
  limit: number,
  path: ReadonlySet<string>,
  offset = 0,
): Promise<string[]> {
  if (path.has(id)) throw new DomainError('Conflict', { reasonCode: 'CollectionCycle' });
  const nextPath = new Set(path);
  nextPath.add(id);

  const collection = await collectionRow(tx, id);
  if (collection.status === 'archived') return [];

  const sourceCollectionIds = (
    await sql<{ id: string }>`select source_collection_id id
      from product_collection_collection where collection_id=${id}
      order by source_collection_id`.execute(tx)
  ).rows.map((row) => row.id);

  const inheritedProductIds: string[] = [];
  for (const sourceId of sourceCollectionIds) {
    const resolved = await resolveCollectionProductIdsInternal(
      tx,
      sourceId,
      MAX_NESTED_COLLECTION_PRODUCTS + 1,
      nextPath,
    );
    if (resolved.length > MAX_NESTED_COLLECTION_PRODUCTS)
      throw new DomainError('Conflict', { reasonCode: 'CollectionSourceTooLarge' });
    inheritedProductIds.push(...resolved);
  }
  const inherited = [...new Set(inheritedProductIds)];
  const inheritedSource = inherited.length
    ? sql`union select inherited.id
        from (values ${sql.join(
          inherited.map((productId) => sql`(${productId}::uuid)`),
          sql`,`,
        )})
          inherited(id)`
    : sql``;

  const sourceCounts = requiredRow(
    (
      await sql<{
        products: string;
        brands: string;
        categories: string;
        collections: string;
        searches: string;
      }>`select
        (select count(*)::text from product_collection_product where collection_id=${id}) products,
        (select count(*)::text from product_collection_brand where collection_id=${id}) brands,
        (select count(*)::text from product_collection_category where collection_id=${id}) categories,
        (select count(*)::text from product_collection_collection where collection_id=${id}) collections,
        (select count(*)::text from product_collection_search_query where collection_id=${id}) searches`.execute(
        tx,
      )
    ).rows[0],
  );
  const hasSources =
    BigInt(sourceCounts.products) +
      BigInt(sourceCounts.brands) +
      BigInt(sourceCounts.categories) +
      BigInt(sourceCounts.collections) +
      BigInt(sourceCounts.searches) >
    0n;

  const min = collection.min_discount_percent;
  const max = collection.max_discount_percent;
  const merchandisingRevision = (
    await sql<{ id: string }>`
      select id
      from merchandising_rule_revision
      where scope_type='product_collection' and scope_id=${id} and state='active'
      limit 1
    `.execute(tx)
  ).rows[0];
  const underlyingOrder =
    collection.sort_mode === 'manual'
      ? sql`explicit_position asc nulls last,p.updated_at desc,p.id desc`
      : collection.sort_mode === 'price_asc'
        ? sql`selling_minor asc nulls last,p.id asc`
        : collection.sort_mode === 'price_desc'
          ? sql`selling_minor desc nulls last,p.id asc`
          : collection.sort_mode === 'discount_desc'
            ? sql`discount_ratio desc nulls last,p.id asc`
            : collection.sort_mode === 'discount_asc'
              ? sql`coalesce(discount_ratio,0) asc,p.id asc`
              : collection.sort_mode === 'best_selling'
                ? sql`coalesce(sold_units,0) desc,p.updated_at desc,p.id desc`
                : collection.sort_mode === 'name_asc'
                  ? sql`lower(p.title) asc,p.id asc`
                  : sql`p.updated_at desc,p.id desc`;
  const order = merchandisingRevision
    ? sql`
        case when merchandising_rule.action='pin' then 0
          when merchandising_rule.action='boost' then 1 else 2 end asc,
        case when merchandising_rule.action='pin' then merchandising_rule.position end asc nulls last,
        case when merchandising_rule.action='boost' then merchandising_rule.priority end desc nulls last,
        ${underlyingOrder}
      `
    : underlyingOrder;

  const rows = (
    await sql<{ id: string }>`
      with recursive selected_categories(id) as (
        select category_id from product_collection_category where collection_id=${id}
        union
        select c.id from category c join selected_categories s on c.parent_id=s.id
      ),
      sourced(product_id) as (
        select product_id from product_collection_product where collection_id=${id}
        union
        select p.id from product p join product_collection_brand b
          on b.collection_id=${id} and b.brand_id=p.brand_id
        union
        select pc.product_id from product_category pc join selected_categories c on c.id=pc.category_id
        ${inheritedSource}
        union
        select sd.resource_id
        from product_collection_search_query q
        join search_control sc on sc.scope_code='public'
        join search_document sd
          on sd.generation_id=sc.active_generation_id
          and sd.resource_kind='product'
          and sd.visible
        join route_claim r
          on r.id=sd.route_id
          and r.status='active'
          and r.kind='product'
          and r.product_id=sd.resource_id
        where q.collection_id=${id}
          and (
            sd.title_normalized=q.normalized_query
            or sd.title_normalized like q.title_prefix_pattern escape '!'
            or sd.document_vector @@ plainto_tsquery('simple',q.alternate_query)
          )
      ),
      candidates as (
        select p.id,
          (select position from product_collection_product e where e.collection_id=${id} and e.product_id=p.id) explicit_position
        from product p
        where p.active
          and (${!hasSources} or p.id in (select product_id from sourced))
      )
      select p.id
      from candidates c
      join product p on p.id=c.id
      ${
        merchandisingRevision
          ? sql`left join merchandising_rule_entry merchandising_rule
              on merchandising_rule.revision_id=${merchandisingRevision.id}
              and merchandising_rule.product_id=p.id`
          : sql``
      }
      left join lateral (
        select pp.selling_minor,
          pp.comparison_minor,
          case when pp.comparison_minor is not null and pp.comparison_minor>pp.selling_minor
            then ((pp.comparison_minor-pp.selling_minor)*1000000)/pp.comparison_minor
            else null end as discount_ratio
        from sku s
        join price_timeline t on t.sku_id=s.id
        join price_period pp on pp.revision_id=t.selected_revision_id
          and pp.valid_from<=now() and (pp.valid_to is null or pp.valid_to>now())
        where s.product_id=p.id and s.status='enabled'
        order by pp.selling_minor asc,s.id asc
        limit 1
      ) commercial on true
      left join lateral (
        select coalesce(sum(ol.quantity),0)::bigint sold_units
        from commerce_order_line ol
        join commerce_order o on o.id=ol.order_id
        where ol.product_id=p.id and o.payment_status='paid'
          and o.status<>'cancelled'
          and o.created_at>=now()-interval '30 days'
      ) sales on ${collection.sort_mode === 'best_selling'}
      where (
        ${min === null} or (
          commercial.comparison_minor is not null and commercial.comparison_minor>commercial.selling_minor
          and (commercial.comparison_minor-commercial.selling_minor)*100 >= ${min ?? 0}*commercial.comparison_minor
        )
      )
      and (
        ${max === null} or (
          commercial.comparison_minor is not null and commercial.comparison_minor>commercial.selling_minor
          and (commercial.comparison_minor-commercial.selling_minor)*100 <= ${max ?? 100}*commercial.comparison_minor
        )
      )
      order by ${order}
      limit ${limit} offset ${offset}
    `.execute(tx)
  ).rows;
  return rows.map((row) => row.id);
}

export function resolveCollectionProductIds(
  tx: TransactionContext,
  id: string,
  limit = 100,
  offset = 0,
): Promise<string[]> {
  return resolveCollectionProductIdsInternal(tx, id, limit, new Set(), offset);
}

async function bannerRow(tx: TransactionContext, id: string, lock = false): Promise<BannerRow> {
  return requiredRow(
    (
      await sql<BannerRow>`select id,version::text,admin_name,title,media_asset_id,mobile_media_asset_id,alt_text,
        target_mode,target_path,dynamic_target_type,dynamic_target_id,open_in_new_tab,ratio,status,created_at,updated_at
        from merchandising_banner where id=${id} ${lock ? sql`for update` : sql``}`.execute(tx)
    ).rows[0],
  );
}

function bannerAdmin(row: BannerRow): Schemas['MerchandisingBannerAdmin'] {
  return {
    id: row.id,
    version: row.version,
    adminName: row.admin_name,
    title: row.title,
    mediaAssetId: row.media_asset_id,
    mobileMediaAssetId: row.mobile_media_asset_id,
    altText: row.alt_text,
    targetMode: row.target_mode,
    targetPath: row.target_path,
    openInNewTab: row.open_in_new_tab,
    dynamicTargetType: row.dynamic_target_type,
    dynamicTargetId: row.dynamic_target_id,
    ratio: row.ratio,
    status: row.status,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export function bannerListItem(
  banner: Schemas['MerchandisingBannerAdmin'],
  media: Schemas['MediaView'] | null,
): Schemas['MerchandisingBannerListItem'] {
  return {
    id: banner.id,
    version: banner.version,
    adminName: banner.adminName,
    title: banner.title,
    mediaAssetId: banner.mediaAssetId,
    mobileMediaAssetId: banner.mobileMediaAssetId ?? null,
    altText: banner.altText,
    targetMode: banner.targetMode,
    targetPath: banner.targetPath,
    dynamicTargetType: banner.dynamicTargetType,
    dynamicTargetId: banner.dynamicTargetId,
    ratio: banner.ratio,
    status: banner.status,
    createdAt: banner.createdAt,
    updatedAt: banner.updatedAt,
    media,
  };
}

export async function getBanner(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['MerchandisingBannerAdmin']> {
  return bannerAdmin(await bannerRow(tx, id));
}

export async function getBanners(
  tx: TransactionContext,
  ids: readonly string[],
): Promise<Map<string, Schemas['MerchandisingBannerAdmin']>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const rows = (
    await sql<BannerRow>`select id,version::text,admin_name,title,media_asset_id,mobile_media_asset_id,alt_text,
      target_mode,target_path,dynamic_target_type,dynamic_target_id,open_in_new_tab,ratio,status,created_at,updated_at
      from merchandising_banner where id in (${sql.join(unique)})`.execute(tx)
  ).rows;
  return new Map(rows.map((row) => [row.id, bannerAdmin(row)]));
}

export function validateExternalTargetUrl(targetUrl: string): void {
  if (
    targetUrl.length > 2000 ||
    targetUrl.includes('\\') ||
    /\s/.test(targetUrl) ||
    /[\u0000-\u001f\u007f]/.test(targetUrl)
  )
    throw new DomainError('ValidationError', { reasonCode: 'ExternalUrlInvalid' });
  let url: URL;
  try {
    url = new URL(targetUrl);
  } catch {
    throw new DomainError('ValidationError', { reasonCode: 'ExternalUrlInvalid' });
  }
  if (
    url.protocol !== 'https:' ||
    !url.hostname ||
    url.username ||
    url.password ||
    url.hostname === 'localhost' ||
    url.hostname.endsWith('.localhost')
  )
    throw new DomainError('ValidationError', { reasonCode: 'ExternalUrlInvalid' });
}

export function validateInternalTargetPath(targetPath: string): void {
  if (
    !targetPath.startsWith('/') ||
    targetPath.startsWith('//') ||
    targetPath.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(targetPath)
  )
    throw new DomainError('ValidationError');
  const base = new URL('https://storefront.invalid');
  const resolved = new URL(targetPath, base);
  if (resolved.origin !== base.origin) throw new DomainError('ValidationError');
}

async function validateBannerTarget(
  tx: TransactionContext,
  targetMode: Schemas['MerchandisingBannerCreate']['targetMode'],
  targetPath: string | null,
  targetType: Schemas['MerchandisingBannerCreate']['dynamicTargetType'],
  targetId: string | null,
): Promise<void> {
  if (targetMode === 'link') {
    if (targetType || targetId) throw new DomainError('ValidationError');
    // Some social and editorial visuals intentionally have no click destination.
    // An omitted target must never silently navigate to the homepage.
    if (targetPath) {
      if (targetPath.startsWith('/')) validateInternalTargetPath(targetPath);
      else validateExternalTargetUrl(targetPath);
    }
    return;
  }
  if (targetMode !== 'dynamic' || !targetType || !targetId || targetPath)
    throw new DomainError('ValidationError');

  if (targetType === 'product_collection') {
    const row = await collectionRow(tx, targetId);
    if (row.status === 'archived') throw new DomainError('ResourceNotFound');
    return;
  }
  if (targetType === 'brand') {
    const exists = (
      await sql<{ value: boolean }>`select exists(
        select 1 from brand where id=${targetId} and status<>'archived'
      ) value`.execute(tx)
    ).rows[0]?.value;
    if (!exists) throw new DomainError('ResourceNotFound');
    return;
  }
  if (targetType === 'product') {
    const exists = (
      await sql<{ value: boolean }>`select exists(
        select 1 from product where id=${targetId} and status<>'archived'
      ) value`.execute(tx)
    ).rows[0]?.value;
    if (!exists) throw new DomainError('ResourceNotFound');
    return;
  }
  const row = requiredRow(
    (
      await sql<{ parent_id: string | null; status: string }>`select parent_id,status from category
        where id=${targetId}`.execute(tx)
    ).rows[0],
  );
  if (row.status === 'archived') throw new DomainError('ResourceNotFound');
  if (targetType === 'category' && row.parent_id !== null)
    throw new DomainError('ValidationError', { reasonCode: 'RootCategoryRequired' });
  if (targetType === 'subcategory' && row.parent_id === null)
    throw new DomainError('ValidationError', { reasonCode: 'SubcategoryRequired' });
}

export async function createBanner(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['MerchandisingBannerCreate'],
): Promise<Schemas['MerchandisingBannerAdmin']> {
  const targetPath = input.targetMode === 'link' ? (input.targetPath ?? null) : null;
  const dynamicTargetType =
    input.targetMode === 'dynamic' ? (input.dynamicTargetType ?? null) : null;
  const dynamicTargetId = input.targetMode === 'dynamic' ? (input.dynamicTargetId ?? null) : null;
  await validateBannerTarget(tx, input.targetMode, targetPath, dynamicTargetType, dynamicTargetId);
  const openInNewTab = Boolean(targetPath?.startsWith('https://')) && (input.openInNewTab ?? true);
  if (input.mobileMediaAssetId && !(await mediaReady(tx, input.mobileMediaAssetId)))
    throw new DomainError('MediaNotReady');
  const id = randomUUID();
  await sql`insert into merchandising_banner(
    id,admin_name,title,media_asset_id,mobile_media_asset_id,alt_text,target_mode,target_path,
    dynamic_target_type,dynamic_target_id,open_in_new_tab,ratio,created_by,updated_by
  ) values(
    ${id},${input.adminName.trim()},${input.title?.trim() || null},${input.mediaAssetId ?? null},
    ${input.mobileMediaAssetId ?? null},${input.altText ?? ''},${input.targetMode},${targetPath},
    ${dynamicTargetType},${dynamicTargetId},${openInNewTab},${input.ratio},${actor.principalId},${actor.principalId}
  )`.execute(tx);
  await replaceMediaHold(tx, 'merchandising_banner', id, null, input.mediaAssetId ?? null);
  await replaceMediaHold(
    tx,
    'merchandising_banner_mobile',
    id,
    null,
    input.mobileMediaAssetId ?? null,
  );
  await audit(tx, actor, 'merchandising.banner.create', 'MerchandisingBanner', id, ['content']);
  return getBanner(tx, id);
}

export async function updateBanner(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['MerchandisingBannerPatch'],
): Promise<Schemas['MerchandisingBannerAdmin']> {
  const before = await bannerRow(tx, id, true);
  requireVersion(before.version, expected);
  if (before.status === 'archived') throw new DomainError('InvalidStateTransition');
  const nextMedia = input.mediaAssetId === undefined ? before.media_asset_id : input.mediaAssetId;
  const nextMobileMedia =
    input.mobileMediaAssetId === undefined
      ? before.mobile_media_asset_id
      : input.mobileMediaAssetId;
  if (nextMobileMedia && !(await mediaReady(tx, nextMobileMedia)))
    throw new DomainError('MediaNotReady');
  const targetMode = input.targetMode ?? before.target_mode;
  const targetPath =
    targetMode === 'link'
      ? input.targetPath === undefined
        ? before.target_mode === 'link'
          ? before.target_path
          : null
        : input.targetPath
      : null;
  const dynamicTargetType =
    targetMode === 'dynamic'
      ? input.dynamicTargetType === undefined
        ? before.target_mode === 'dynamic'
          ? before.dynamic_target_type
          : null
        : input.dynamicTargetType
      : null;
  const dynamicTargetId =
    targetMode === 'dynamic'
      ? input.dynamicTargetId === undefined
        ? before.target_mode === 'dynamic'
          ? before.dynamic_target_id
          : null
        : input.dynamicTargetId
      : null;
  await validateBannerTarget(tx, targetMode, targetPath, dynamicTargetType, dynamicTargetId);
  const openInNewTab =
    Boolean(targetPath?.startsWith('https://')) &&
    (input.openInNewTab ?? (before.target_path === targetPath ? before.open_in_new_tab : true));
  if (before.status === 'active') {
    if (!nextMedia) throw new DomainError('Conflict', { reasonCode: 'BannerMediaRequired' });
    if (!(await mediaReady(tx, nextMedia))) throw new DomainError('MediaNotReady');
  }
  await sql`update merchandising_banner set
    admin_name=${input.adminName?.trim() ?? before.admin_name},
    title=${input.title === undefined ? before.title : input.title?.trim() || null},
    media_asset_id=${nextMedia},
    mobile_media_asset_id=${nextMobileMedia},
    alt_text=${input.altText ?? before.alt_text},
    target_mode=${targetMode},
    target_path=${targetPath},
    dynamic_target_type=${dynamicTargetType},
    dynamic_target_id=${dynamicTargetId},
    open_in_new_tab=${openInNewTab},
    ratio=${input.ratio ?? before.ratio},
    version=version+1,updated_at=now(),updated_by=${actor.principalId}
    where id=${id}`.execute(tx);
  await replaceMediaHold(tx, 'merchandising_banner', id, before.media_asset_id, nextMedia);
  await replaceMediaHold(
    tx,
    'merchandising_banner_mobile',
    id,
    before.mobile_media_asset_id,
    nextMobileMedia,
  );
  if (before.mobile_media_asset_id !== nextMobileMedia)
    await retireUnreferencedMedia(tx, actor, before.mobile_media_asset_id);
  await audit(
    tx,
    actor,
    'merchandising.banner.update',
    'MerchandisingBanner',
    id,
    Object.keys(input),
  );
  return getBanner(tx, id);
}

async function bannerListRow(
  tx: TransactionContext,
  id: string,
  lock = false,
): Promise<BannerListRow> {
  return requiredRow(
    (
      await sql<BannerListRow>`select id,version::text,admin_name,display_name,status,created_at,updated_at
        from merchandising_banner_list where id=${id} ${lock ? sql`for update` : sql``}`.execute(tx)
    ).rows[0],
  );
}

export async function bannerListBannerIds(tx: TransactionContext, id: string): Promise<string[]> {
  return (
    await sql<{ id: string }>`select banner_id id from merchandising_banner_list_banner
      where banner_list_id=${id} order by position`.execute(tx)
  ).rows.map((row) => row.id);
}

export async function bannerListBannerIdsByList(
  tx: TransactionContext,
  ids: readonly string[],
): Promise<Map<string, string[]>> {
  const unique = [...new Set(ids)];
  const result = new Map(unique.map((id) => [id, [] as string[]]));
  if (!unique.length) return result;
  const rows = (
    await sql<{ banner_list_id: string; banner_id: string }>`select banner_list_id,banner_id
      from merchandising_banner_list_banner where banner_list_id in (${sql.join(unique)})
      order by banner_list_id,position`.execute(tx)
  ).rows;
  for (const row of rows) result.get(row.banner_list_id)!.push(row.banner_id);
  return result;
}

async function requireBanners(tx: TransactionContext, ids: readonly string[]): Promise<void> {
  if (!ids.length) return;
  const rows = (
    await sql<{ id: string }>`select id from merchandising_banner
      where id in (${sql.join(ids)})`.execute(tx)
  ).rows;
  if (new Set(rows.map((row) => row.id)).size !== new Set(ids).size)
    throw new DomainError('ResourceNotFound');
}

async function replaceBannerListItems(
  tx: TransactionContext,
  id: string,
  ids: readonly string[],
): Promise<void> {
  await requireBanners(tx, ids);
  await sql`delete from merchandising_banner_list_banner where banner_list_id=${id}`.execute(tx);
  for (const [position, bannerId] of ids.entries())
    await sql`insert into merchandising_banner_list_banner(banner_list_id,banner_id,position)
      values(${id},${bannerId},${position})`.execute(tx);
}

export async function getBannerList(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['MerchandisingBannerListAdmin']> {
  const row = await bannerListRow(tx, id);
  return {
    id: row.id,
    version: row.version,
    adminName: row.admin_name,
    displayName: row.display_name,
    bannerIds: await bannerListBannerIds(tx, id),
    status: row.status,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function createBannerList(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['MerchandisingBannerListCreate'],
): Promise<Schemas['MerchandisingBannerListAdmin']> {
  await requireBanners(tx, input.bannerIds);
  const id = randomUUID();
  await sql`insert into merchandising_banner_list(
    id,admin_name,display_name,created_by,updated_by
  ) values(
    ${id},${input.adminName.trim()},${input.displayName?.trim() || null},
    ${actor.principalId},${actor.principalId}
  )`.execute(tx);
  await replaceBannerListItems(tx, id, input.bannerIds);
  await audit(tx, actor, 'merchandising.banner_list.create', 'MerchandisingBannerList', id, [
    'admin_name',
    'display_name',
    'banners',
  ]);
  return getBannerList(tx, id);
}

export async function updateBannerList(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['MerchandisingBannerListPatch'],
): Promise<Schemas['MerchandisingBannerListAdmin']> {
  const before = await bannerListRow(tx, id, true);
  requireVersion(before.version, expected);
  if (before.status === 'archived') throw new DomainError('InvalidStateTransition');
  const ids = input.bannerIds ?? (await bannerListBannerIds(tx, id));
  if (before.status === 'active') await validateActiveBannerList(tx, ids);
  if (input.bannerIds) await replaceBannerListItems(tx, id, ids);
  await sql`update merchandising_banner_list set
    admin_name=${input.adminName?.trim() ?? before.admin_name},
    display_name=${input.displayName === undefined ? before.display_name : input.displayName?.trim() || null},
    version=version+1,updated_at=now(),updated_by=${actor.principalId}
    where id=${id}`.execute(tx);
  await audit(
    tx,
    actor,
    'merchandising.banner_list.update',
    'MerchandisingBannerList',
    id,
    Object.keys(input),
  );
  return getBannerList(tx, id);
}

async function validateActiveBannerList(
  tx: TransactionContext,
  ids: readonly string[],
): Promise<void> {
  if (!ids.length) throw new DomainError('Conflict', { reasonCode: 'BannerListRequiresBanner' });
  for (const id of ids) {
    const banner = await bannerRow(tx, id);
    if (banner.status !== 'active')
      throw new DomainError('Conflict', { reasonCode: 'InactiveBanner' });
    if (!banner.media_asset_id)
      throw new DomainError('Conflict', { reasonCode: 'BannerMediaRequired' });
    if (!(await mediaReady(tx, banner.media_asset_id))) throw new DomainError('MediaNotReady');
  }
}

async function transitionBannerList(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  target: 'active' | 'archived',
  reason: string,
): Promise<Schemas['MerchandisingBannerListAdmin']> {
  const before = await bannerListRow(tx, id, true);
  requireVersion(before.version, expected);
  if (
    (target === 'active' && before.status !== 'draft') ||
    (target === 'archived' && before.status === 'archived')
  )
    throw new DomainError('InvalidStateTransition');
  if (target === 'active') await validateActiveBannerList(tx, await bannerListBannerIds(tx, id));
  if (target === 'archived' && (await referencedByPublishedHome(tx, 'bannerList', id)))
    throw new DomainError('Conflict', { reasonCode: 'PublishedHomeReference' });
  await sql`update merchandising_banner_list set status=${target},
    archived_at=case when ${target}='archived' then now() else null end,
    version=version+1,updated_at=now(),updated_by=${actor.principalId}
    where id=${id}`.execute(tx);
  await audit(
    tx,
    actor,
    'merchandising.banner_list.' + target,
    'MerchandisingBannerList',
    id,
    ['status'],
    reason,
  );
  return getBannerList(tx, id);
}

export const activateBannerList = (
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
) => transitionBannerList(tx, actor, id, expected, 'active', reason);

export const archiveBannerList = (
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
) => transitionBannerList(tx, actor, id, expected, 'archived', reason);

export async function deleteBannerList(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<{ deleted: true }> {
  const before = await bannerListRow(tx, id, true);
  requireVersion(before.version, expected);
  await lockPublishedHomeForDeletion(tx);
  if (await referencedByPublishedHome(tx, 'bannerList', id))
    throw new DomainError('Conflict', { reasonCode: 'PublishedHomeReference' });
  await sql`update home_template set version=version+1,updated_at=now()
    where id in (select r.template_id from home_template_revision r
      join home_section s on s.revision_id=r.id where s.banner_list_id=${id})`.execute(tx);
  await sql`delete from home_section where banner_list_id=${id}`.execute(tx);
  await sql`delete from merchandising_banner_list where id=${id}`.execute(tx);
  await audit(
    tx,
    actor,
    'merchandising.banner_list.delete',
    'MerchandisingBannerList',
    id,
    ['deleted'],
    reason,
  );
  return { deleted: true };
}

export async function bannerListIds(
  tx: TransactionContext,
  search: string,
  limit: number,
  position: CursorPosition | null,
): Promise<Array<{ id: string; sort: string }>> {
  const query = '%' + search.trim().toLowerCase() + '%';
  const rows = (
    await sql<{ id: string; updated_at: Date }>`select id,updated_at from merchandising_banner_list
      where (${search.trim()}='' or lower(admin_name) like ${query} or lower(coalesce(display_name,'')) like ${query})
      ${position ? sql`and (updated_at,id)<(${position.sort}::timestamptz,${position.id}::uuid)` : sql``}
      order by updated_at desc,id desc limit ${limit + 1}`.execute(tx)
  ).rows;
  return rows.map((row) => ({ id: row.id, sort: row.updated_at.toISOString() }));
}

async function landingRow(tx: TransactionContext, id: string, lock = false): Promise<LandingRow> {
  return requiredRow(
    (
      await sql<LandingRow>`select id,version::text,admin_name,display_name,display_style,background_type,background_color,gradient_from,gradient_to,gradient_angle,status,created_at,updated_at
    from merchandising_landing where id=${id} ${lock ? sql`for update` : sql``}`.execute(tx)
    ).rows[0],
  );
}

async function landingItems(
  tx: TransactionContext,
  landingId: string,
): Promise<Schemas['MerchandisingLandingItemAdmin'][]> {
  const rows = (
    await sql<
      {
        id: string;
        target_type: 'brand' | 'category' | 'subcategory' | 'product_collection' | 'external';
        target_id: string | null;
        target_url: string | null;
        open_in_new_tab: boolean;
        title: string | null;
        media_asset_id: string;
        position: number;
      } & LandingItemVisualRow
    >`
    select id,target_type,target_id,target_url,open_in_new_tab,title,media_asset_id,position,
    background_type,background_color,gradient_from,gradient_to,gradient_angle from merchandising_landing_item
    where landing_id=${landingId} order by position,id`.execute(tx)
  ).rows;
  return rows.map((r) => ({
    id: r.id,
    targetType: r.target_type,
    targetId: r.target_id,
    targetUrl: r.target_url,
    openInNewTab: r.open_in_new_tab,
    title: r.title,
    mediaAssetId: r.media_asset_id,
    position: r.position,
    background: landingItemBackground(r),
  }));
}

async function validateLandingItems(
  tx: TransactionContext,
  items: Schemas['MerchandisingLandingItemWrite'][],
): Promise<void> {
  if (!items.length)
    throw new DomainError('ValidationError', { reasonCode: 'LandingItemsRequired' });
  for (const item of items) {
    const background = item.background ?? DEFAULT_LANDING_ITEM_BACKGROUND;
    validateCollectionVisual(
      background.backgroundType,
      background.backgroundColor,
      background.gradientFrom,
      background.gradientTo,
    );
    if (item.targetType === 'external') {
      if (item.targetId || !item.targetUrl)
        throw new DomainError('ValidationError', { reasonCode: 'ExternalUrlRequired' });
      validateExternalTargetUrl(item.targetUrl);
    } else {
      if (!item.targetId || item.targetUrl)
        throw new DomainError('ValidationError', { reasonCode: 'LandingTargetRequired' });
      await validateBannerTarget(tx, 'dynamic', null, item.targetType, item.targetId);
    }
    if (!(await mediaReady(tx, item.mediaAssetId))) throw new DomainError('MediaNotReady');
  }
}

async function replaceLandingItems(
  tx: TransactionContext,
  landingId: string,
  items: Schemas['MerchandisingLandingItemWrite'][],
): Promise<void> {
  const previous = await landingItems(tx, landingId);
  for (const item of previous)
    await replaceMediaHold(tx, 'merchandising_landing_item', item.id, item.mediaAssetId, null);
  await sql`delete from merchandising_landing_item where landing_id=${landingId}`.execute(tx);
  for (const [position, item] of items.entries()) {
    const itemId = randomUUID();
    const background = item.background ?? DEFAULT_LANDING_ITEM_BACKGROUND;
    await sql`insert into merchandising_landing_item(id,landing_id,target_type,target_id,target_url,open_in_new_tab,title,media_asset_id,position,
      background_type,background_color,gradient_from,gradient_to,gradient_angle)
      values(${itemId},${landingId},${item.targetType},${item.targetId ?? null},${item.targetUrl ?? null},${item.targetType === 'external' && (item.openInNewTab ?? true)},${item.title?.trim() || null},${item.mediaAssetId},${position},
      ${background.backgroundType},${background.backgroundColor},${background.gradientFrom},${background.gradientTo},${background.gradientAngle})`.execute(
      tx,
    );
    await replaceMediaHold(tx, 'merchandising_landing_item', itemId, null, item.mediaAssetId);
  }
}

export async function getLanding(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['MerchandisingLandingAdmin']> {
  const row = await landingRow(tx, id);
  return {
    id: row.id,
    version: row.version,
    adminName: row.admin_name,
    displayName: row.display_name,
    displayStyle: row.display_style,
    backgroundType: row.background_type,
    backgroundColor: row.background_color,
    gradientFrom: row.gradient_from,
    gradientTo: row.gradient_to,
    gradientAngle: row.gradient_angle,
    items: await landingItems(tx, id),
    status: row.status,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function getLandings(
  tx: TransactionContext,
  ids: readonly string[],
): Promise<Map<string, Schemas['MerchandisingLandingAdmin']>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const rows = (
    await sql<LandingRow>`select id,version::text,admin_name,display_name,display_style,background_type,background_color,gradient_from,gradient_to,gradient_angle,status,created_at,updated_at
      from merchandising_landing where id in (${sql.join(unique)})`.execute(tx)
  ).rows;
  const itemRows = (
    await sql<
      {
        landing_id: string;
        id: string;
        target_type: 'brand' | 'category' | 'subcategory' | 'product_collection' | 'external';
        target_id: string | null;
        target_url: string | null;
        open_in_new_tab: boolean;
        title: string | null;
        media_asset_id: string;
        position: number;
      } & LandingItemVisualRow
    >`select landing_id,id,target_type,target_id,target_url,open_in_new_tab,title,media_asset_id,position,
      background_type,background_color,gradient_from,gradient_to,gradient_angle
      from merchandising_landing_item where landing_id in (${sql.join(unique)})
      order by landing_id,position,id`.execute(tx)
  ).rows;
  const items = new Map<string, Schemas['MerchandisingLandingItemAdmin'][]>();
  for (const id of unique) items.set(id, []);
  for (const item of itemRows)
    items.get(item.landing_id)!.push({
      id: item.id,
      targetType: item.target_type,
      targetId: item.target_id,
      targetUrl: item.target_url,
      openInNewTab: item.open_in_new_tab,
      title: item.title,
      mediaAssetId: item.media_asset_id,
      position: item.position,
      background: landingItemBackground(item),
    });
  return new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        version: row.version,
        adminName: row.admin_name,
        displayName: row.display_name,
        displayStyle: row.display_style,
        backgroundType: row.background_type,
        backgroundColor: row.background_color,
        gradientFrom: row.gradient_from,
        gradientTo: row.gradient_to,
        gradientAngle: row.gradient_angle,
        items: items.get(row.id) ?? [],
        status: row.status,
        createdAt: row.created_at.toISOString(),
        updatedAt: row.updated_at.toISOString(),
      },
    ]),
  );
}

export async function landingListItems(
  tx: TransactionContext,
  ids: readonly string[],
): Promise<Schemas['MerchandisingLandingListItem'][]> {
  const unique = [...new Set(ids)];
  if (!unique.length) return [];
  const rows = (
    await sql<{
      id: string;
      version: string;
      admin_name: string;
      subtitle: string | null;
      media_asset_id: string | null;
      status: ContentStatus;
      created_at: Date;
      updated_at: Date;
      display_name: string | null;
      item_count: number;
    }>`select l.id,l.version::text,l.admin_name,l.subtitle,l.media_asset_id,l.status,
      l.created_at,l.updated_at,l.display_name,
      (select count(*)::integer from merchandising_landing_item i where i.landing_id=l.id) item_count
      from merchandising_landing l where l.id in (${sql.join(unique)})`.execute(tx)
  ).rows;
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.map((id) => {
    const row = requiredRow(byId.get(id));
    return {
      id: row.id,
      version: row.version,
      adminName: row.admin_name,
      subtitle: row.subtitle,
      mediaAssetId: row.media_asset_id,
      status: row.status,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      displayName: row.display_name,
      itemCount: row.item_count,
    };
  });
}

export async function createLanding(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['MerchandisingLandingCreate'],
): Promise<Schemas['MerchandisingLandingAdmin']> {
  await validateLandingItems(tx, input.items);
  validateCollectionVisual(
    input.backgroundType ?? 'none',
    input.backgroundColor ?? null,
    input.gradientFrom ?? null,
    input.gradientTo ?? null,
  );
  const id = randomUUID();
  await sql`insert into merchandising_landing(id,admin_name,display_name,display_style,background_type,background_color,
    gradient_from,gradient_to,gradient_angle,created_by,created_by_service_code,updated_by,updated_by_service_code)
    values(${id},${input.adminName.trim()},${input.displayName?.trim() || null},${input.displayStyle ?? 'default'},
      ${input.backgroundType ?? 'none'},${input.backgroundColor ?? null},${input.gradientFrom ?? null},
      ${input.gradientTo ?? null},${input.gradientAngle ?? 135},${actor.principalId},${actor.serviceCode},${actor.principalId},${actor.serviceCode})`.execute(
    tx,
  );
  await replaceLandingItems(tx, id, input.items);
  await audit(tx, actor, 'merchandising.landing.create', 'MerchandisingLanding', id, [
    'content',
    'items',
  ]);
  return getLanding(tx, id);
}

export async function updateLanding(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['MerchandisingLandingPatch'],
): Promise<Schemas['MerchandisingLandingAdmin']> {
  const before = await landingRow(tx, id, true);
  requireVersion(before.version, expected);
  if (before.status === 'archived') throw new DomainError('InvalidStateTransition');
  if (input.items) await validateLandingItems(tx, input.items);
  validateCollectionVisual(
    input.backgroundType ?? before.background_type,
    input.backgroundColor === undefined ? before.background_color : input.backgroundColor,
    input.gradientFrom === undefined ? before.gradient_from : input.gradientFrom,
    input.gradientTo === undefined ? before.gradient_to : input.gradientTo,
  );
  await sql`update merchandising_landing set admin_name=${input.adminName?.trim() ?? before.admin_name},
    display_name=${input.displayName === undefined ? before.display_name : input.displayName?.trim() || null},
    display_style=${input.displayStyle ?? before.display_style},
    background_type=${input.backgroundType ?? before.background_type},
    background_color=${input.backgroundColor === undefined ? before.background_color : input.backgroundColor},
    gradient_from=${input.gradientFrom === undefined ? before.gradient_from : input.gradientFrom},
    gradient_to=${input.gradientTo === undefined ? before.gradient_to : input.gradientTo},
    gradient_angle=${input.gradientAngle ?? before.gradient_angle},
    version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode} where id=${id}`.execute(
    tx,
  );
  if (input.items) await replaceLandingItems(tx, id, input.items);
  await audit(
    tx,
    actor,
    'merchandising.landing.update',
    'MerchandisingLanding',
    id,
    Object.keys(input),
  );
  return getLanding(tx, id);
}

async function mediaReady(tx: TransactionContext, id: string): Promise<boolean> {
  return (
    await sql<{ ready: boolean }>`select exists(
      select 1 from media_asset where id=${id} and state='ready'
    ) ready`.execute(tx)
  ).rows[0]!.ready;
}

async function transitionBanner(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  target: 'active' | 'archived',
  reason: string,
): Promise<Schemas['MerchandisingBannerAdmin']> {
  const before = await bannerRow(tx, id, true);
  requireVersion(before.version, expected);
  if (
    (target === 'active' && before.status !== 'draft') ||
    (target === 'archived' && before.status === 'archived')
  )
    throw new DomainError('InvalidStateTransition');
  if (target === 'archived' && (await referencedByPublishedHome(tx, 'banner', id)))
    throw new DomainError('Conflict', { reasonCode: 'PublishedHomeReference' });
  if (target === 'active') {
    if (!before.media_asset_id)
      throw new DomainError('Conflict', { reasonCode: 'BannerMediaRequired' });
    if (!(await mediaReady(tx, before.media_asset_id))) throw new DomainError('MediaNotReady');
  }
  await sql`update merchandising_banner set status=${target},
    archived_at=case when ${target}='archived' then now() else null end,
    version=version+1,updated_at=now(),updated_by=${actor.principalId}
    where id=${id}`.execute(tx);
  if (target === 'archived')
    await replaceMediaHold(tx, 'merchandising_banner', id, before.media_asset_id, null);
  if (target === 'archived')
    await replaceMediaHold(
      tx,
      'merchandising_banner_mobile',
      id,
      before.mobile_media_asset_id,
      null,
    );
  await audit(
    tx,
    actor,
    'merchandising.banner.' + target,
    'MerchandisingBanner',
    id,
    ['status'],
    reason,
  );
  return getBanner(tx, id);
}

async function transitionLanding(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  target: 'active' | 'archived',
  reason: string,
): Promise<Schemas['MerchandisingLandingAdmin']> {
  const before = await landingRow(tx, id, true);
  requireVersion(before.version, expected);
  if (
    (target === 'active' && before.status !== 'draft') ||
    (target === 'archived' && before.status === 'archived')
  )
    throw new DomainError('InvalidStateTransition');
  if (target === 'archived' && (await referencedByPublishedHome(tx, 'landing', id)))
    throw new DomainError('Conflict', { reasonCode: 'PublishedHomeReference' });
  if (target === 'active')
    await validateLandingItems(
      tx,
      (await landingItems(tx, id)).map(
        ({ targetType, targetId, targetUrl, openInNewTab, title, mediaAssetId, background }) => ({
          targetType,
          targetId,
          targetUrl,
          openInNewTab,
          title,
          mediaAssetId,
          background,
        }),
      ),
    );
  await sql`update merchandising_landing set status=${target},
    archived_at=case when ${target}='archived' then now() else null end,
    version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode}
    where id=${id}`.execute(tx);
  await audit(
    tx,
    actor,
    'merchandising.landing.' + target,
    'MerchandisingLanding',
    id,
    ['status'],
    reason,
  );
  return getLanding(tx, id);
}

export async function deleteBanner(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<{ deleted: true }> {
  const before = await bannerRow(tx, id, true);
  requireVersion(before.version, expected);
  await lockPublishedHomeForDeletion(tx);
  if (await referencedByPublishedHome(tx, 'banner', id))
    throw new DomainError('Conflict', { reasonCode: 'PublishedHomeReference' });
  const listIds = (
    await sql<{ id: string }>`select banner_list_id id from merchandising_banner_list_banner
      where banner_id=${id}`.execute(tx)
  ).rows.map((row) => row.id);
  const sectionIds = (
    await sql<{
      id: string;
    }>`select section_id id from home_section_banner where banner_id=${id}`.execute(tx)
  ).rows.map((row) => row.id);
  await sql`update home_template set version=version+1,updated_at=now()
    where id in (select r.template_id from home_template_revision r
      join home_section s on s.revision_id=r.id
      join home_section_banner b on b.section_id=s.id where b.banner_id=${id})`.execute(tx);
  await sql`delete from home_section_banner where banner_id=${id}`.execute(tx);
  for (const sectionId of sectionIds)
    await sql`delete from home_section s where s.id=${sectionId}
      and not exists(select 1 from home_section_banner b where b.section_id=s.id)`.execute(tx);

  await sql`delete from merchandising_banner_list_banner where banner_id=${id}`.execute(tx);
  for (const listId of listIds)
    await sql`update merchandising_banner_list set
      status=case when status='active' and not exists(
        select 1 from merchandising_banner_list_banner where banner_list_id=${listId}
      ) then 'draft' else status end,
      version=version+1,updated_at=now(),updated_by=${actor.principalId}
      where id=${listId}`.execute(tx);

  await sql`delete from merchandising_banner where id=${id}`.execute(tx);
  await replaceMediaHold(tx, 'merchandising_banner', id, before.media_asset_id, null);
  await replaceMediaHold(tx, 'merchandising_banner_mobile', id, before.mobile_media_asset_id, null);
  await retireUnreferencedMedia(tx, actor, before.media_asset_id);
  if (before.mobile_media_asset_id !== before.media_asset_id)
    await retireUnreferencedMedia(tx, actor, before.mobile_media_asset_id);
  await audit(
    tx,
    actor,
    'merchandising.banner.delete',
    'MerchandisingBanner',
    id,
    ['deleted'],
    reason,
  );
  return { deleted: true };
}

export const activateBanner = (
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
) => transitionBanner(tx, actor, id, expected, 'active', reason);

export const archiveBanner = (
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
) => transitionBanner(tx, actor, id, expected, 'archived', reason);

export const activateLanding = (
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
) => transitionLanding(tx, actor, id, expected, 'active', reason);

export const archiveLanding = (
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
) => transitionLanding(tx, actor, id, expected, 'archived', reason);

export async function bannerIds(
  tx: TransactionContext,
  search: string,
  limit: number,
  position: CursorPosition | null,
): Promise<Array<{ id: string; sort: string }>> {
  const query = '%' + search.trim().toLowerCase() + '%';
  const rows = (
    await sql<{ id: string; updated_at: Date }>`select id,updated_at from merchandising_banner
      where (${search.trim()}='' or lower(admin_name) like ${query})
      ${position ? sql`and (updated_at,id)<(${position.sort}::timestamptz,${position.id}::uuid)` : sql``}
      order by updated_at desc,id desc limit ${limit + 1}`.execute(tx)
  ).rows;
  return rows.map((row) => ({ id: row.id, sort: row.updated_at.toISOString() }));
}

export async function landingIds(
  tx: TransactionContext,
  search: string,
  limit: number,
  position: CursorPosition | null,
): Promise<Array<{ id: string; sort: string }>> {
  const query = '%' + search.trim().toLowerCase() + '%';
  const rows = (
    await sql<{ id: string; updated_at: Date }>`select id,updated_at from merchandising_landing
      where (${search.trim()}='' or lower(admin_name) like ${query})
      ${position ? sql`and (updated_at,id)<(${position.sort}::timestamptz,${position.id}::uuid)` : sql``}
      order by updated_at desc,id desc limit ${limit + 1}`.execute(tx)
  ).rows;
  return rows.map((row) => ({ id: row.id, sort: row.updated_at.toISOString() }));
}

interface TemplateRow {
  id: string;
  version: string;
  code: string;
  draft_revision_id: string;
  published_revision_id: string | null;
}
interface RevisionRow {
  id: string;
  revision_number: string;
  state: 'draft' | 'published' | 'superseded';
  created_at: Date;
  published_at: Date | null;
}
interface PublicationScheduleRow {
  id: string;
  version: string;
  template_id: string;
  revision_id: string;
  template_version: string;
  publish_at: Date;
  reason: string;
  status: 'scheduled' | 'completed' | 'cancelled' | 'failed';
  requested_by: string;
  created_at: Date;
  updated_at: Date;
  completed_at: Date | null;
  cancelled_at: Date | null;
  failure_code: string | null;
}

async function templateRow(tx: TransactionContext, lock = false): Promise<TemplateRow> {
  return requiredRow(
    (
      await sql<TemplateRow>`select id,version::text,code,draft_revision_id,published_revision_id
        from home_template where code='homepage' ${lock ? sql`for update` : sql``}`.execute(tx)
    ).rows[0],
  );
}

async function revisionRow(tx: TransactionContext, id: string): Promise<RevisionRow> {
  return requiredRow(
    (
      await sql<RevisionRow>`select id,revision_number::text,state,created_at,published_at
        from home_template_revision where id=${id}`.execute(tx)
    ).rows[0],
  );
}

async function scheduledPublicationRow(
  tx: TransactionContext,
  templateId: string,
  lock = false,
): Promise<PublicationScheduleRow | null> {
  return (
    (
      await sql<PublicationScheduleRow>`select id,version::text,template_id,revision_id,
      template_version::text,publish_at,reason,status,requested_by,created_at,updated_at,
      completed_at,cancelled_at,failure_code
      from home_template_publication_schedule
      where template_id=${templateId} and status='scheduled'
      ${lock ? sql`for update` : sql``}`.execute(tx)
    ).rows[0] ?? null
  );
}

function publicationScheduleAdmin(
  row: PublicationScheduleRow | null,
): Schemas['HomeTemplatePublicationSchedule'] | null {
  if (!row) return null;
  return {
    id: row.id,
    version: row.version,
    revisionId: row.revision_id,
    revisionNumber: '',
    publishAt: row.publish_at.toISOString(),
    reason: row.reason,
    status: row.status,
    requestedBy: row.requested_by,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    completedAt: row.completed_at?.toISOString() ?? null,
    cancelledAt: row.cancelled_at?.toISOString() ?? null,
    failureCode: row.failure_code,
  };
}

async function scheduledPublicationAdmin(
  tx: TransactionContext,
  templateId: string,
): Promise<Schemas['HomeTemplatePublicationSchedule'] | null> {
  const row = await scheduledPublicationRow(tx, templateId);
  if (!row) return null;
  const revision = await revisionRow(tx, row.revision_id);
  return { ...publicationScheduleAdmin(row)!, revisionNumber: revision.revision_number };
}

async function assertNoScheduledPublication(
  tx: TransactionContext,
  templateId: string,
): Promise<void> {
  if (await scheduledPublicationRow(tx, templateId))
    throw new DomainError('Conflict', { reasonCode: 'HomepagePublicationScheduled' });
}

type HomeSectionReferences = {
  bannerIds: string[];
  landingIds: string[];
  brandIds: string[];
  categoryIds: string[];
  readingArticleIds: string[];
};

async function sectionReferences(
  tx: TransactionContext,
  sectionIds: readonly string[],
): Promise<Map<string, HomeSectionReferences>> {
  const references = new Map<string, HomeSectionReferences>(
    sectionIds.map((id): [string, HomeSectionReferences] => [
      id,
      { bannerIds: [], landingIds: [], brandIds: [], categoryIds: [], readingArticleIds: [] },
    ]),
  );
  if (!sectionIds.length) return references;

  async function append(
    table:
      | 'home_section_banner'
      | 'home_section_landing'
      | 'home_section_brand'
      | 'home_section_category'
      | 'home_section_article',
    column: 'banner_id' | 'landing_id' | 'brand_id' | 'category_id' | 'article_id',
    key: keyof HomeSectionReferences,
  ) {
    const rows = (
      await sql<{ section_id: string; id: string }>`select section_id,${sql.ref(column)} as id
        from ${sql.table(table)} where section_id in (${sql.join(sectionIds)})
        order by section_id,position`.execute(tx)
    ).rows;
    for (const row of rows) references.get(row.section_id)![key].push(row.id);
  }

  await append('home_section_banner', 'banner_id', 'bannerIds');
  await append('home_section_landing', 'landing_id', 'landingIds');
  await append('home_section_brand', 'brand_id', 'brandIds');
  await append('home_section_category', 'category_id', 'categoryIds');
  await append('home_section_article', 'article_id', 'readingArticleIds');
  return references;
}

async function homeSections(
  tx: TransactionContext,
  revisionId: string,
): Promise<Schemas['HomeSectionAdmin'][]> {
  const rows = (
    await sql<{
      id: string;
      section_type: Schemas['HomeSectionAdmin']['sectionType'];
      display_style: NonNullable<Schemas['HomeSectionAdmin']['displayStyle']>;
      title: string | null;
      position: number;
      enabled: boolean;
      max_items: number | null;
      product_collection_id: string | null;
      banner_list_id: string | null;
      readings_source: Schemas['HomeSectionAdmin']['readingsSource'];
      reading_category_id: string | null;
      reading_tag_id: string | null;
    }>`select id,section_type,display_style,title,position,enabled,max_items,product_collection_id,banner_list_id,
        readings_source,reading_category_id,reading_tag_id
      from home_section where revision_id=${revisionId} order by position`.execute(tx)
  ).rows;
  const references = await sectionReferences(
    tx,
    rows.map((row) => row.id),
  );
  return rows.map((row) => ({
    id: row.id,
    position: row.position,
    sectionType: row.section_type,
    displayStyle: row.display_style,
    title: row.title,
    enabled: row.enabled,
    maxItems: row.max_items,
    productCollectionId: row.product_collection_id,
    bannerListId: row.banner_list_id,
    readingsSource: row.readings_source,
    readingCategoryId: row.reading_category_id,
    readingTagId: row.reading_tag_id,
    ...references.get(row.id)!,
  }));
}

export async function getHomeTemplate(
  tx: TransactionContext,
): Promise<Schemas['HomeTemplateAdmin']> {
  const template = await templateRow(tx);
  const draft = await revisionRow(tx, template.draft_revision_id);
  const published = template.published_revision_id
    ? await revisionRow(tx, template.published_revision_id)
    : null;
  return {
    id: template.id,
    version: template.version,
    code: template.code,
    draftRevisionNumber: draft.revision_number,
    publishedRevisionNumber: published?.revision_number ?? null,
    scheduledPublication: await scheduledPublicationAdmin(tx, template.id),
    sections: await homeSections(tx, draft.id),
  };
}

export async function publishedHomeSections(
  tx: TransactionContext,
): Promise<Schemas['HomeSectionAdmin'][]> {
  const template = await templateRow(tx);
  if (!template.published_revision_id) return [];
  return (await homeSections(tx, template.published_revision_id)).filter(
    (section) => section.enabled,
  );
}

async function revisionByNumber(
  tx: TransactionContext,
  templateId: string,
  revisionNumber: string,
): Promise<RevisionRow> {
  if (!/^[1-9][0-9]*$/.test(revisionNumber)) throw new DomainError('ValidationError');
  return requiredRow(
    (
      await sql<RevisionRow>`select id,revision_number::text,state,created_at,published_at
        from home_template_revision
        where template_id=${templateId} and revision_number=${revisionNumber}::bigint`.execute(tx)
    ).rows[0],
  );
}

export async function homeTemplateHistory(
  tx: TransactionContext,
): Promise<Schemas['HomeTemplateRevisionPage']> {
  const template = await templateRow(tx);
  const rows = (
    await sql<RevisionRow>`select id,revision_number::text,state,created_at,published_at
      from home_template_revision where template_id=${template.id}
      order by revision_number desc limit 100`.execute(tx)
  ).rows;
  return {
    items: rows.map((row) => ({
      revisionNumber: row.revision_number,
      state: row.state,
      createdAt: row.created_at.toISOString(),
      publishedAt: row.published_at?.toISOString() ?? null,
      isCurrentDraft: row.id === template.draft_revision_id,
      isCurrentPublished: row.id === template.published_revision_id,
    })),
  };
}

export async function previewHomeTemplate(
  tx: TransactionContext,
  revisionNumber?: string,
): Promise<Schemas['HomeTemplatePreview']> {
  const template = await templateRow(tx);
  const revision = revisionNumber
    ? await revisionByNumber(tx, template.id, revisionNumber)
    : await revisionRow(tx, template.draft_revision_id);
  return {
    revisionNumber: revision.revision_number,
    state: revision.state,
    isCurrentDraft: revision.id === template.draft_revision_id,
    isCurrentPublished: revision.id === template.published_revision_id,
    sections: await homeSections(tx, revision.id),
  };
}

export async function rollbackHomeTemplateDraft(
  tx: TransactionContext,
  actor: Actor,
  expected: string | undefined,
  input: Schemas['HomeTemplateRollback'],
): Promise<Schemas['HomeTemplateAdmin']> {
  const template = await templateRow(tx, true);
  requireVersion(template.version, expected);
  await assertNoScheduledPublication(tx, template.id);
  const source = await revisionByNumber(tx, template.id, input.revisionNumber);
  if (source.id === template.draft_revision_id)
    throw new DomainError('Conflict', { reasonCode: 'RevisionAlreadyDraft' });
  const draft = await revisionRow(tx, template.draft_revision_id);
  if (draft.state !== 'draft') throw new DomainError('Conflict');
  await sql`delete from home_section where revision_id=${draft.id}`.execute(tx);
  await cloneRevisionSections(tx, source.id, draft.id);
  await sql`update home_template set version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=null
    where id=${template.id}`.execute(tx);
  await audit(
    tx,
    actor,
    'merchandising.home_template.rollback',
    'HomeTemplate',
    template.id,
    ['draft_revision'],
    input.reason,
  );
  return getHomeTemplate(tx);
}

export async function scheduleHomeTemplatePublication(
  tx: TransactionContext,
  actor: Actor,
  expected: string | undefined,
  input: Schemas['HomeTemplateScheduleWrite'],
): Promise<Schemas['HomeTemplateAdmin']> {
  const template = await templateRow(tx, true);
  requireVersion(template.version, expected);
  await assertNoScheduledPublication(tx, template.id);
  if (!actor.principalId) throw new DomainError('PermissionDenied');
  const publishAt = new Date(input.publishAt);
  const now = new Date();
  if (!Number.isFinite(publishAt.getTime()) || publishAt <= now)
    throw new DomainError('ValidationError');
  if (publishAt.getTime() - now.getTime() > 366 * 24 * 60 * 60 * 1000)
    throw new DomainError('ValidationError');
  const draft = await revisionRow(tx, template.draft_revision_id);
  if (draft.state !== 'draft') throw new DomainError('Conflict');
  await validateHomePublish(tx, draft.id);
  const nextVersion = (BigInt(template.version) + 1n).toString();
  await sql`insert into home_template_publication_schedule(
    id,template_id,revision_id,template_version,publish_at,reason,requested_by
  ) values(
    ${randomUUID()},${template.id},${draft.id},${nextVersion},${publishAt.toISOString()},
    ${input.reason.trim()},${actor.principalId}
  )`.execute(tx);
  await sql`update home_template set version=${nextVersion},updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=null
    where id=${template.id}`.execute(tx);
  await audit(
    tx,
    actor,
    'merchandising.home_template.schedule',
    'HomeTemplate',
    template.id,
    ['scheduled_publication'],
    input.reason,
  );
  return getHomeTemplate(tx);
}

export async function cancelHomeTemplatePublication(
  tx: TransactionContext,
  actor: Actor,
  expected: string | undefined,
  input: Schemas['HomeTemplateScheduleCancel'],
): Promise<Schemas['HomeTemplateAdmin']> {
  const template = await templateRow(tx, true);
  requireVersion(template.version, expected);
  const schedule = await scheduledPublicationRow(tx, template.id, true);
  if (!schedule || schedule.id !== input.scheduleId) throw new DomainError('ResourceNotFound');
  await sql`update home_template_publication_schedule
    set status='cancelled',cancelled_at=now(),version=version+1,updated_at=now()
    where id=${schedule.id}`.execute(tx);
  await sql`update home_template set version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=null
    where id=${template.id}`.execute(tx);
  await audit(
    tx,
    actor,
    'merchandising.home_template.schedule.cancel',
    'HomeTemplate',
    template.id,
    ['scheduled_publication'],
    input.reason,
  );
  return getHomeTemplate(tx);
}

type NormalizedHomeSectionWrite = Schemas['HomeSectionWrite'] & {
  readingsSource: Schemas['HomeSectionAdmin']['readingsSource'];
  readingArticleIds: string[];
  readingCategoryId: string | null;
  readingTagId: string | null;
};

function normalizeHomeSectionWrite(
  section: Schemas['HomeSectionWrite'],
): NormalizedHomeSectionWrite {
  return {
    ...section,
    readingsSource: section.readingsSource ?? null,
    readingArticleIds: section.readingArticleIds ?? [],
    readingCategoryId: section.readingCategoryId ?? null,
    readingTagId: section.readingTagId ?? null,
  };
}

function assertSectionShape(section: NormalizedHomeSectionWrite): void {
  if (
    section.displayStyle &&
    section.displayStyle !== 'default' &&
    !['category_row', 'brand_row'].includes(section.sectionType)
  )
    throw new DomainError('ValidationError', { reasonCode: 'UnsupportedSectionDisplayStyle' });
  const counts = {
    banners: section.bannerIds.length,
    landings: section.landingIds.length,
    brands: section.brandIds.length,
    categories: section.categoryIds.length,
    articles: section.readingArticleIds.length,
  };
  const noRefs = Object.values(counts).every((value) => value === 0);
  const only = (...allowed: Array<keyof typeof counts>) =>
    Object.entries(counts).every(
      ([key, value]) => allowed.includes(key as keyof typeof counts) || value === 0,
    );
  const hasReadingConfig =
    section.readingsSource !== null ||
    section.readingArticleIds.length > 0 ||
    section.readingCategoryId !== null ||
    section.readingTagId !== null;
  if (section.sectionType !== 'readings' && hasReadingConfig)
    throw new DomainError('ValidationError', { reasonCode: 'UnexpectedReadingsConfiguration' });

  switch (section.sectionType) {
    case 'mega_banner':
      if (
        counts.banners < 1 ||
        counts.banners > HOMEPAGE_COMPOSITION_POLICY.sections.mega_banner.maxItems ||
        !only('banners') ||
        section.productCollectionId ||
        section.bannerListId
      )
        throw new DomainError('ValidationError');
      break;
    case 'banner':
      if (
        counts.banners !== 1 ||
        !only('banners') ||
        section.productCollectionId ||
        section.bannerListId
      )
        throw new DomainError('ValidationError');
      break;
    case 'banner_list':
      if (!section.bannerListId || !noRefs || section.productCollectionId)
        throw new DomainError('ValidationError');
      break;
    case 'product_collection':
      if (!section.productCollectionId || section.bannerListId || !noRefs)
        throw new DomainError('ValidationError');
      break;
    case 'landing_row':
      if (
        counts.landings < 1 ||
        !only('landings') ||
        section.productCollectionId ||
        section.bannerListId
      )
        throw new DomainError('ValidationError');
      break;
    case 'brand_row':
      if (!only('brands') || section.productCollectionId || section.bannerListId)
        throw new DomainError('ValidationError');
      break;
    case 'category_row':
      if (!only('categories') || section.productCollectionId || section.bannerListId)
        throw new DomainError('ValidationError');
      break;
    case 'readings': {
      if (!section.readingsSource || section.productCollectionId || section.bannerListId)
        throw new DomainError('ValidationError', { reasonCode: 'ReadingsSourceRequired' });
      if (!only('articles'))
        throw new DomainError('ValidationError', { reasonCode: 'InvalidReadingsReferences' });
      const source = section.readingsSource;
      const valid =
        (source === 'manual' &&
          counts.articles > 0 &&
          !section.readingCategoryId &&
          !section.readingTagId) ||
        (source === 'category' &&
          counts.articles === 0 &&
          Boolean(section.readingCategoryId) &&
          !section.readingTagId) ||
        (source === 'tag' &&
          counts.articles === 0 &&
          !section.readingCategoryId &&
          Boolean(section.readingTagId)) ||
        ((source === 'latest' || source === 'featured') &&
          counts.articles === 0 &&
          !section.readingCategoryId &&
          !section.readingTagId);
      if (!valid)
        throw new DomainError('ValidationError', { reasonCode: 'InvalidReadingsSourceShape' });
      break;
    }
  }
}

async function validateSectionReferences(
  tx: TransactionContext,
  section: NormalizedHomeSectionWrite,
): Promise<void> {
  assertSectionShape(section);
  if (section.productCollectionId) await collectionRow(tx, section.productCollectionId);
  if (section.bannerListId) await bannerListRow(tx, section.bannerListId);
  if (section.bannerIds.length) {
    const rows = (
      await sql<{ id: string }>`select id from merchandising_banner
        where id in (${sql.join(section.bannerIds)})`.execute(tx)
    ).rows;
    if (rows.length !== section.bannerIds.length) throw new DomainError('ResourceNotFound');
  }
  if (section.landingIds.length) {
    const rows = (
      await sql<{ id: string }>`select id from merchandising_landing
        where id in (${sql.join(section.landingIds)})`.execute(tx)
    ).rows;
    if (rows.length !== section.landingIds.length) throw new DomainError('ResourceNotFound');
  }
  await requireBrands(tx, section.brandIds);
  await requireCategories(tx, section.categoryIds);
  if (section.readingArticleIds.length) {
    const rows = (
      await sql<{ id: string }>`select id from content_article
        where id in (${sql.join(section.readingArticleIds)})`.execute(tx)
    ).rows;
    if (rows.length !== section.readingArticleIds.length) throw new DomainError('ResourceNotFound');
  }
  if (section.readingCategoryId) {
    const exists = (
      await sql<{ id: string }>`select id from content_category
        where id=${section.readingCategoryId} and active`.execute(tx)
    ).rows[0];
    if (!exists) throw new DomainError('ResourceNotFound');
  }
  if (section.readingTagId) {
    const exists = (
      await sql<{ id: string }>`select id from content_tag
        where id=${section.readingTagId} and active`.execute(tx)
    ).rows[0];
    if (!exists) throw new DomainError('ResourceNotFound');
  }
}

async function insertSectionRefs(
  tx: TransactionContext,
  sectionId: string,
  section: NormalizedHomeSectionWrite,
): Promise<void> {
  for (const [position, bannerId] of section.bannerIds.entries())
    await sql`insert into home_section_banner(section_id,banner_id,position)
      values(${sectionId},${bannerId},${position})`.execute(tx);
  for (const [position, landingId] of section.landingIds.entries())
    await sql`insert into home_section_landing(section_id,landing_id,position)
      values(${sectionId},${landingId},${position})`.execute(tx);
  for (const [position, brandId] of section.brandIds.entries())
    await sql`insert into home_section_brand(section_id,brand_id,position)
      values(${sectionId},${brandId},${position})`.execute(tx);
  for (const [position, categoryId] of section.categoryIds.entries())
    await sql`insert into home_section_category(section_id,category_id,position)
      values(${sectionId},${categoryId},${position})`.execute(tx);
  for (const [position, articleId] of section.readingArticleIds.entries())
    await sql`insert into home_section_article(section_id,article_id,position)
      values(${sectionId},${articleId},${position})`.execute(tx);
}

export async function updateHomeTemplateDraft(
  tx: TransactionContext,
  actor: Actor,
  expected: string | undefined,
  input: Schemas['HomeTemplateDraftWrite'],
): Promise<Schemas['HomeTemplateAdmin']> {
  const template = await templateRow(tx, true);
  requireVersion(template.version, expected);
  await assertNoScheduledPublication(tx, template.id);
  const draft = await revisionRow(tx, template.draft_revision_id);
  if (draft.state !== 'draft') throw new DomainError('Conflict');
  const sections = input.sections.map(normalizeHomeSectionWrite);
  for (const section of sections) await validateSectionReferences(tx, section);

  await sql`delete from home_section where revision_id=${draft.id}`.execute(tx);
  for (const [position, section] of sections.entries()) {
    const sectionId = randomUUID();
    await sql`insert into home_section(
      id,revision_id,section_type,title,position,enabled,max_items,product_collection_id,banner_list_id,display_style,
      readings_source,reading_category_id,reading_tag_id
    ) values(
      ${sectionId},${draft.id},${section.sectionType},${section.title?.trim() || null},
      ${position},${section.enabled},${section.maxItems ?? null},${section.productCollectionId ?? null},
      ${section.bannerListId ?? null},${section.displayStyle ?? 'default'},${section.readingsSource},${section.readingCategoryId},
      ${section.readingTagId}
    )`.execute(tx);
    await insertSectionRefs(tx, sectionId, section);
  }
  await sql`update home_template set version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode}
    where id=${template.id}`.execute(tx);
  await audit(
    tx,
    actor,
    'merchandising.home_template.draft.update',
    'HomeTemplate',
    template.id,
    ['sections'],
    input.reason,
  );
  return getHomeTemplate(tx);
}

function assertHomepagePublishSectionLimit(section: Schemas['HomeSectionAdmin']): void {
  if (section.sectionType === 'landing_row') return; // Landing resource determines its own item count.
  const requested = homepageSectionRequestedLimit(section.sectionType, section.maxItems);
  const maximum = HOMEPAGE_COMPOSITION_POLICY.sections[section.sectionType].maxItems;
  if (requested > maximum)
    throw new DomainError('Conflict', {
      reasonCode: 'HomepageSectionItemLimitExceeded',
      sectionId: section.id,
      sectionType: section.sectionType,
      requested,
      maximum,
    });
}

async function validateHomePublish(tx: TransactionContext, revisionId: string): Promise<void> {
  const draftSections = await homeSections(tx, revisionId);
  if (!draftSections.length)
    throw new DomainError('Conflict', { reasonCode: 'HomepageRequiresSection' });

  const enabled = draftSections.filter((item) => item.enabled);
  const landingIds = [...new Set(enabled.flatMap((section) => section.landingIds))];
  const landingById: Awaited<ReturnType<typeof getLandings>> = landingIds.length
    ? await getLandings(tx, landingIds)
    : new Map<string, Schemas['MerchandisingLandingAdmin']>();
  const landingItemCount = (section: Schemas['HomeSectionAdmin']) =>
    section.landingIds.reduce((total, id) => total + (landingById.get(id)?.items.length ?? 0), 0);
  for (const section of enabled) {
    assertHomepagePublishSectionLimit(section);
    if (section.sectionType === 'product_collection') {
      const row = await collectionRow(tx, section.productCollectionId!);
      if (row.status !== 'active')
        throw new DomainError('Conflict', { reasonCode: 'InactiveProductCollection' });
    }
    if (section.bannerListId) {
      const list = await bannerListRow(tx, section.bannerListId);
      if (list.status !== 'active')
        throw new DomainError('Conflict', { reasonCode: 'InactiveBannerList' });
      await validateActiveBannerList(tx, await bannerListBannerIds(tx, section.bannerListId));
    }
    if (section.bannerIds.length) {
      for (const id of section.bannerIds) {
        const banner = await bannerRow(tx, id);
        if (banner.status !== 'active')
          throw new DomainError('Conflict', { reasonCode: 'InactiveBanner' });
        if (!banner.media_asset_id)
          throw new DomainError('Conflict', { reasonCode: 'BannerMediaRequired' });
        if (!(await mediaReady(tx, banner.media_asset_id))) throw new DomainError('MediaNotReady');
      }
    }
    if (section.landingIds.length) {
      const activeCount = section.landingIds.filter(
        (id) => landingById.get(id)?.status === 'active',
      ).length;
      if (activeCount !== section.landingIds.length)
        throw new DomainError('Conflict', { reasonCode: 'InactiveLanding' });
      const itemCount = landingItemCount(section);
      if (itemCount > HOMEPAGE_COMPOSITION_POLICY.sections.landing_row.maxItems)
        throw new DomainError('Conflict', {
          reasonCode: 'HomepageSectionItemLimitExceeded',
          sectionId: section.id,
          sectionType: section.sectionType,
          requested: itemCount,
          maximum: HOMEPAGE_COMPOSITION_POLICY.sections.landing_row.maxItems,
        });
    }
    if (section.brandIds.length) {
      const count = requiredRow(
        (
          await sql<{ value: number }>`select count(*)::int value from brand
            where id in (${sql.join(section.brandIds)}) and status='active'`.execute(tx)
        ).rows[0],
      ).value;
      if (count !== section.brandIds.length)
        throw new DomainError('Conflict', { reasonCode: 'InactiveBrand' });
    }
    if (section.categoryIds.length) {
      const count = requiredRow(
        (
          await sql<{ value: number }>`select count(*)::int value from category
            where id in (${sql.join(section.categoryIds)}) and status='active'`.execute(tx)
        ).rows[0],
      ).value;
      if (count !== section.categoryIds.length)
        throw new DomainError('Conflict', { reasonCode: 'InactiveCategory' });
    }
  }

  const excess = homepageCompositionExcess(
    homepageCompositionUsage(
      enabled.map((section) => ({
        sectionType: section.sectionType,
        maxItems: section.maxItems,
        selectedItemCount:
          section.sectionType === 'landing_row'
            ? landingItemCount(section)
            : section.sectionType === 'brand_row'
              ? section.brandIds.length
              : section.sectionType === 'category_row'
                ? section.categoryIds.length
                : section.sectionType === 'readings'
                  ? section.readingArticleIds.length
                  : section.bannerIds.length,
      })),
    ),
  );
  if (excess)
    throw new DomainError('Conflict', {
      reasonCode: 'HomepageCompositionBudgetExceeded',
      ...excess,
    });
}

async function cloneRevisionSections(
  tx: TransactionContext,
  fromRevision: string,
  toRevision: string,
): Promise<void> {
  const source = await homeSections(tx, fromRevision);
  for (const section of source) {
    const id = randomUUID();
    await sql`insert into home_section(
      id,revision_id,section_type,title,position,enabled,max_items,product_collection_id,banner_list_id,display_style,
      readings_source,reading_category_id,reading_tag_id
    ) values(
      ${id},${toRevision},${section.sectionType},${section.title},${section.position},
      ${section.enabled},${section.maxItems},${section.productCollectionId},${section.bannerListId},${section.displayStyle ?? 'default'},
      ${section.readingsSource},${section.readingCategoryId},${section.readingTagId}
    )`.execute(tx);
    await insertSectionRefs(tx, id, section);
  }
}

async function applyHomeTemplatePublication(
  tx: TransactionContext,
  actor: Actor,
  template: TemplateRow,
  draft: RevisionRow,
  reason: string,
  validate = true,
): Promise<void> {
  if (draft.state !== 'draft') throw new DomainError('Conflict');
  if (validate) await validateHomePublish(tx, draft.id);

  if (template.published_revision_id)
    await sql`update home_template_revision set state='superseded'
      where id=${template.published_revision_id} and state='published'`.execute(tx);

  await sql`update home_template_revision set state='published',published_at=now(),
    published_by=${actor.principalId} where id=${draft.id}`.execute(tx);

  const nextId = randomUUID();
  const nextNumber = (BigInt(draft.revision_number) + 1n).toString();
  await sql`insert into home_template_revision(
    id,template_id,revision_number,state,created_by,created_by_service_code
  ) values(${nextId},${template.id},${nextNumber},'draft',${actor.principalId},${actor.serviceCode})`.execute(
    tx,
  );
  await cloneRevisionSections(tx, draft.id, nextId);

  await sql`update home_template set published_revision_id=${draft.id},draft_revision_id=${nextId},
    version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode}
    where id=${template.id}`.execute(tx);
  await audit(
    tx,
    actor,
    'merchandising.home_template.publish',
    'HomeTemplate',
    template.id,
    ['published_revision'],
    reason,
  );
}

export async function publishHomeTemplate(
  tx: TransactionContext,
  actor: Actor,
  expected: string | undefined,
  reason: string,
): Promise<Schemas['HomeTemplateAdmin']> {
  const template = await templateRow(tx, true);
  requireVersion(template.version, expected);
  await assertNoScheduledPublication(tx, template.id);
  const draft = await revisionRow(tx, template.draft_revision_id);
  await applyHomeTemplatePublication(tx, actor, template, draft, reason);
  return getHomeTemplate(tx);
}

async function scheduledPublisherCanPublish(
  tx: TransactionContext,
  principalId: string,
): Promise<boolean> {
  return requiredRow(
    (
      await sql<{ value: boolean }>`select exists(
        select 1 from identity_principal p
        join admin_user u on u.principal_id=p.id and u.status='active'
        join admin_user_role ur on ur.admin_user_id=u.id
        join admin_role r on r.id=ur.role_id and r.status='active'
        join role_permission rp on rp.role_id=r.id
        join permission permission on permission.id=rp.permission_id
        where p.id=${principalId} and p.status='active' and permission.code='content.publish'
      ) value`.execute(tx)
    ).rows[0],
  ).value;
}

async function failScheduledHomeTemplatePublication(
  tx: TransactionContext,
  scheduleId: string,
  templateId: string,
  failureCode: string,
): Promise<void> {
  await sql`update home_template_publication_schedule
    set status='failed',failure_code=${failureCode},completed_at=now(),
      version=version+1,updated_at=now()
    where id=${scheduleId}`.execute(tx);
  await createNotification(tx, {
    dedupeKey: 'home-publish-failed:' + scheduleId + ':' + failureCode,
    severity: 'error',
    title: 'انتشار زمان‌بندی‌شده ناموفق بود',
    body: 'انتشار صفحه اصلی با خطای ' + failureCode + ' متوقف شد.',
    audienceCapability: 'content.publish',
    resourceType: 'HomeTemplate',
    resourceId: templateId,
  });
}

async function executeScheduledHomeTemplatePublication(
  db: Database,
  scheduleId: string,
): Promise<boolean> {
  return writeTransaction(db, async (tx) => {
    const scheduleHint = (
      await sql<{ template_id: string }>`select template_id
        from home_template_publication_schedule
        where id=${scheduleId} and status='scheduled'`.execute(tx)
    ).rows[0];
    if (!scheduleHint) return false;

    const template = await templateRow(tx, true);
    if (template.id !== scheduleHint.template_id) return false;
    const schedule = await scheduledPublicationRow(tx, template.id, true);
    if (!schedule || schedule.id !== scheduleId || schedule.publish_at > new Date()) return false;
    const draft = await revisionRow(tx, template.draft_revision_id);

    if (
      schedule.template_version !== template.version ||
      schedule.revision_id !== draft.id ||
      draft.state !== 'draft'
    ) {
      await failScheduledHomeTemplatePublication(tx, schedule.id, template.id, 'stale_schedule');
      return false;
    }

    if (!(await scheduledPublisherCanPublish(tx, schedule.requested_by))) {
      await failScheduledHomeTemplatePublication(
        tx,
        schedule.id,
        template.id,
        'permission_revoked',
      );
      return false;
    }

    try {
      await validateHomePublish(tx, draft.id);
    } catch (error) {
      if (!(error instanceof DomainError)) throw error;
      await failScheduledHomeTemplatePublication(
        tx,
        schedule.id,
        template.id,
        'publication_not_ready',
      );
      return false;
    }

    const actor: Actor = {
      principalId: schedule.requested_by,
      serviceCode: null,
      operationId: randomUUID(),
      requestId: randomUUID(),
    };
    await applyHomeTemplatePublication(tx, actor, template, draft, schedule.reason, false);
    await sql`update home_template_publication_schedule
      set status='completed',completed_at=now(),version=version+1,updated_at=now()
      where id=${schedule.id}`.execute(tx);
    return true;
  });
}

export async function processDueHomeTemplatePublications(db: Database): Promise<number> {
  const due = (
    await sql<{ id: string }>`select id from home_template_publication_schedule
      where status='scheduled' and publish_at<=now()
      order by publish_at,id limit 20`.execute(db)
  ).rows;
  let completed = 0;
  for (const row of due)
    if (await executeScheduledHomeTemplatePublication(db, row.id)) completed += 1;
  return completed;
}
