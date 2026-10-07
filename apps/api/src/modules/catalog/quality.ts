import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';
import type { Schemas } from '../../foundation/records.js';
import type { cursorCodec } from '../../foundation/cursor.js';
import { DomainError } from '../../foundation/domain-error.js';

export const catalogQualityIssueKinds = [
  'missing_brand',
  'missing_category',
  'missing_description',
  'missing_primary_media',
  'primary_media_not_ready',
  'missing_enabled_sku',
  'missing_current_price',
  'missing_inventory_account',
  'missing_seo_route',
  'legacy_review_identity_conflict',
  'legacy_sales_identity_conflict',
] as const;

export const productQualityScoreVersion = 'product-readiness-v1' as const;
export const productQualityScoreCheckKeys = [
  'brand',
  'taxonomy',
  'description',
  'primary_media',
  'sellable_sku',
  'current_price',
  'inventory',
  'seo_route',
] as const;

type QualityIssueKind = (typeof catalogQualityIssueKinds)[number];
type ProductQualityScoreCheckKey = (typeof productQualityScoreCheckKeys)[number];

type QualityRow = {
  product_id: string;
  title: string;
  active: boolean;
  updated_at: Date;
  quality_score: number;
  missing_brand: boolean;
  missing_category: boolean;
  missing_description: boolean;
  missing_primary_media: boolean;
  primary_media_not_ready: boolean;
  missing_enabled_sku: boolean;
  missing_current_price: boolean;
  missing_inventory_account: boolean;
  missing_seo_route: boolean;
  legacy_review_identity_conflict: boolean;
  legacy_sales_identity_conflict: boolean;
};

function qualityProjection() {
  return sql`
    with category_product as (
      select distinct product_id from product_category
    ),
    current_price_sku as (
      select distinct pt.sku_id
      from price_timeline pt
      join price_period pp on pp.revision_id=pt.selected_revision_id
        and pp.valid_from<=now() and (pp.valid_to is null or pp.valid_to>now())
    ),
    active_inventory_sku as (
      select distinct ia.sku_id
      from inventory_account ia
      join stock_location sl on sl.id=ia.stock_location_id and sl.status='active'
    ),
    sku_quality as (
      select s.product_id,
        count(*) filter(where s.status='enabled')::int enabled_sku_count,
        count(*) filter(where s.status='enabled' and cp.sku_id is null)::int
          missing_current_price_count,
        count(*) filter(where s.status='enabled' and ai.sku_id is null)::int
          missing_inventory_count
      from sku s
      left join current_price_sku cp on cp.sku_id=s.id
      left join active_inventory_sku ai on ai.sku_id=s.id
      group by s.product_id
    ),
    review_conflict_product as (
      select distinct pr.product_id
      from product_review pr
      join (
        select source_kind,source_product_id
        from product_review
        where source_kind='legacy_woocommerce' and source_product_id is not null
        group by source_kind,source_product_id
        having count(distinct product_id)>1
      ) conflict on conflict.source_kind=pr.source_kind
        and conflict.source_product_id=pr.source_product_id
    ),
    sales_conflict_product as (
      select distinct ls.product_id
      from legacy_product_sales_snapshot ls
      join (
        select source_kind,source_product_id
        from legacy_product_sales_snapshot
        where source_kind='legacy_woocommerce' and source_product_id is not null
        group by source_kind,source_product_id
        having count(distinct product_id)>1
      ) conflict on conflict.source_kind=ls.source_kind
        and conflict.source_product_id=ls.source_product_id
    )
    select p.id product_id,p.title,p.active,p.updated_at,
      (p.brand_id is null) missing_brand,
      (pc.product_id is null) missing_category,
      (
        nullif(btrim(coalesce(p.short_description,'')),'') is null
        and p.body_document is null
      ) missing_description,
      (pm.product_id is null) missing_primary_media,
      (pm.product_id is not null and ma.state<>'ready') primary_media_not_ready,
      (coalesce(sq.enabled_sku_count,0)=0) missing_enabled_sku,
      (
        coalesce(sq.enabled_sku_count,0)>0
        and coalesce(sq.missing_current_price_count,0)>0
      ) missing_current_price,
      (
        coalesce(sq.enabled_sku_count,0)>0
        and coalesce(sq.missing_inventory_count,0)>0
      ) missing_inventory_account,
      (rc.product_id is null) missing_seo_route,
      (review_conflict.product_id is not null) legacy_review_identity_conflict,
      (sales_conflict.product_id is not null) legacy_sales_identity_conflict
    from product p
    left join category_product pc on pc.product_id=p.id
    left join product_media pm on pm.product_id=p.id and pm.is_primary
    left join media_asset ma on ma.id=pm.media_asset_id
    left join sku_quality sq on sq.product_id=p.id
    left join route_claim rc on rc.product_id=p.id and rc.kind='product' and rc.status='active'
    left join review_conflict_product review_conflict on review_conflict.product_id=p.id
    left join sales_conflict_product sales_conflict on sales_conflict.product_id=p.id
    where p.status<>'archived'
  `;
}

function scoredQualityProjection() {
  return sql`
    select q0.*,
      round(
        100.0 * (
          (not q0.missing_brand)::int
          + (not q0.missing_category)::int
          + (not q0.missing_description)::int
          + (not q0.missing_primary_media and not q0.primary_media_not_ready)::int
          + (not q0.missing_enabled_sku)::int
          + (not q0.missing_enabled_sku and not q0.missing_current_price)::int
          + (not q0.missing_enabled_sku and not q0.missing_inventory_account)::int
          + (not q0.missing_seo_route)::int
        ) / ${productQualityScoreCheckKeys.length}
      )::int quality_score
    from (${qualityProjection()}) q0
  `;
}

function issuePredicate(kind: QualityIssueKind | 'all') {
  switch (kind) {
    case 'missing_brand':
      return sql`q.missing_brand`;
    case 'missing_category':
      return sql`q.missing_category`;
    case 'missing_description':
      return sql`q.missing_description`;
    case 'missing_primary_media':
      return sql`q.missing_primary_media`;
    case 'primary_media_not_ready':
      return sql`q.primary_media_not_ready`;
    case 'missing_enabled_sku':
      return sql`q.missing_enabled_sku`;
    case 'missing_current_price':
      return sql`q.missing_current_price`;
    case 'missing_inventory_account':
      return sql`q.missing_inventory_account`;
    case 'missing_seo_route':
      return sql`q.missing_seo_route`;
    case 'legacy_review_identity_conflict':
      return sql`q.legacy_review_identity_conflict`;
    case 'legacy_sales_identity_conflict':
      return sql`q.legacy_sales_identity_conflict`;
    case 'all':
      return sql`(
        q.missing_brand or q.missing_category or q.missing_description or q.missing_primary_media
        or q.primary_media_not_ready or q.missing_enabled_sku or q.missing_current_price
        or q.missing_inventory_account or q.missing_seo_route
        or q.legacy_review_identity_conflict or q.legacy_sales_identity_conflict
      )`;
  }
}

function issues(row: QualityRow): QualityIssueKind[] {
  return catalogQualityIssueKinds.filter((kind) => row[kind]);
}

function scoreChecks(
  row: QualityRow,
): Array<{ key: ProductQualityScoreCheckKey; passed: boolean }> {
  return [
    { key: 'brand', passed: !row.missing_brand },
    { key: 'taxonomy', passed: !row.missing_category },
    { key: 'description', passed: !row.missing_description },
    {
      key: 'primary_media',
      passed: !row.missing_primary_media && !row.primary_media_not_ready,
    },
    { key: 'sellable_sku', passed: !row.missing_enabled_sku },
    {
      key: 'current_price',
      passed: !row.missing_enabled_sku && !row.missing_current_price,
    },
    {
      key: 'inventory',
      passed: !row.missing_enabled_sku && !row.missing_inventory_account,
    },
    { key: 'seo_route', passed: !row.missing_seo_route },
  ];
}

export async function catalogQualityPage(
  tx: TransactionContext,
  query: Record<string, unknown>,
  cursor: ReturnType<typeof cursorCodec>,
): Promise<Schemas['CatalogQualityPage']> {
  const limit = typeof query['limit'] === 'number' ? Math.min(query['limit'], 100) : 25;
  const q = typeof query['q'] === 'string' ? query['q'].trim() : '';
  const issueInput = typeof query['issue'] === 'string' ? query['issue'] : 'all';
  if (issueInput !== 'all' && !catalogQualityIssueKinds.includes(issueInput as QualityIssueKind))
    throw new DomainError('ValidationError');
  const issue = issueInput as QualityIssueKind | 'all';
  const maxScore =
    typeof query['maxScore'] === 'number' && Number.isInteger(query['maxScore'])
      ? query['maxScore']
      : undefined;
  if (maxScore !== undefined && (maxScore < 0 || maxScore > 100))
    throw new DomainError('ValidationError');
  const position = cursor.decode(query['cursor']);

  const rows = (
    await sql<QualityRow>`
      with q as (${scoredQualityProjection()})
      select * from q
      where ${issuePredicate(issue)}
        and (${q}='' or q.title ilike '%' || ${q} || '%')
        and (${maxScore ?? null}::int is null or q.quality_score<=${maxScore ?? null}::int)
        ${
          position
            ? sql`and (q.updated_at,q.product_id)<(${position.sort}::timestamptz,${position.id}::uuid)`
            : sql``
        }
      order by q.updated_at desc,q.product_id desc
      limit ${limit + 1}
    `.execute(tx)
  ).rows;
  const visible = rows.slice(0, limit);
  const last = visible.at(-1);

  const summary = (
    await sql<{
      total_products: number;
      products_with_issues: number;
      average_quality_score: number;
      ready_products: number;
      critical_quality_products: number;
      needs_attention_products: number;
      nearly_ready_products: number;
      missing_brand: number;
      missing_category: number;
      missing_description: number;
      missing_primary_media: number;
      primary_media_not_ready: number;
      missing_enabled_sku: number;
      missing_current_price: number;
      missing_inventory_account: number;
      missing_seo_route: number;
      legacy_review_identity_conflict: number;
      legacy_sales_identity_conflict: number;
    }>`
      with q as (${scoredQualityProjection()})
      select count(*)::int total_products,
        count(*) filter (where ${issuePredicate('all')})::int products_with_issues,
        coalesce(round(avg(q.quality_score)),0)::int average_quality_score,
        count(*) filter (where q.quality_score=100)::int ready_products,
        count(*) filter (where q.quality_score<50)::int critical_quality_products,
        count(*) filter (where q.quality_score between 50 and 74)::int needs_attention_products,
        count(*) filter (where q.quality_score between 75 and 99)::int nearly_ready_products,
        count(*) filter (where q.missing_brand)::int missing_brand,
        count(*) filter (where q.missing_category)::int missing_category,
        count(*) filter (where q.missing_description)::int missing_description,
        count(*) filter (where q.missing_primary_media)::int missing_primary_media,
        count(*) filter (where q.primary_media_not_ready)::int primary_media_not_ready,
        count(*) filter (where q.missing_enabled_sku)::int missing_enabled_sku,
        count(*) filter (where q.missing_current_price)::int missing_current_price,
        count(*) filter (where q.missing_inventory_account)::int missing_inventory_account,
        count(*) filter (where q.missing_seo_route)::int missing_seo_route,
        count(*) filter (where q.legacy_review_identity_conflict)::int legacy_review_identity_conflict,
        count(*) filter (where q.legacy_sales_identity_conflict)::int legacy_sales_identity_conflict
      from q
    `.execute(tx)
  ).rows[0]!;

  return {
    summary: {
      totalProducts: summary.total_products,
      productsWithIssues: summary.products_with_issues,
      averageQualityScore: summary.average_quality_score,
      readyProducts: summary.ready_products,
      criticalQualityProducts: summary.critical_quality_products,
      needsAttentionProducts: summary.needs_attention_products,
      nearlyReadyProducts: summary.nearly_ready_products,
      missingBrand: summary.missing_brand,
      missingCategory: summary.missing_category,
      missingDescription: summary.missing_description,
      missingPrimaryMedia: summary.missing_primary_media,
      primaryMediaNotReady: summary.primary_media_not_ready,
      missingEnabledSku: summary.missing_enabled_sku,
      missingCurrentPrice: summary.missing_current_price,
      missingInventoryAccount: summary.missing_inventory_account,
      missingSeoRoute: summary.missing_seo_route,
      legacyReviewIdentityConflict: summary.legacy_review_identity_conflict,
      legacySalesIdentityConflict: summary.legacy_sales_identity_conflict,
    },
    items: visible.map((row) => ({
      productId: row.product_id,
      title: row.title,
      active: row.active,
      updatedAt: row.updated_at.toISOString(),
      qualityScore: row.quality_score,
      scoreVersion: productQualityScoreVersion,
      scoreChecks: scoreChecks(row),
      issues: issues(row),
    })),
    pageInfo: {
      nextCursor:
        rows.length > limit && last
          ? cursor.encode({ id: last.product_id, sort: last.updated_at.toISOString() })
          : null,
      hasNextPage: rows.length > limit,
    },
  };
}
