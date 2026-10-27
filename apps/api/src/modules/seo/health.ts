import { sql } from 'kysely';
import type { Schemas } from '../../foundation/records.js';
import { DomainError } from '../../foundation/domain-error.js';
import type { TransactionContext } from '../../foundation/transaction.js';
import type { cursorCodec } from '../../foundation/cursor.js';

export const seoHealthIssueKinds = [
  'missing_metadata',
  'missing_title',
  'missing_description',
  'indexability_visibility_mismatch',
  'orphan_owner_route',
  'redirect_chain',
  'redirect_target_inactive',
  'sitemap_excluded_indexable',
  'migration_path_mismatch',
] as const;

export type SeoHealthIssueKind = (typeof seoHealthIssueKinds)[number];

interface SeoHealthRow {
  route_id: string;
  path: string;
  kind: 'product' | 'category' | 'brand' | 'redirect';
  owner_id: string | null;
  target_route_id: string | null;
  status: 'active' | 'retired';
  indexable: boolean | null;
  owner_active: boolean | null;
  target_kind: 'product' | 'category' | 'brand' | 'redirect' | null;
  target_status: 'active' | 'retired' | null;
  updated_at: Date;
  missing_metadata: boolean;
  missing_title: boolean;
  missing_description: boolean;
  indexability_visibility_mismatch: boolean;
  orphan_owner_route: boolean;
  redirect_chain: boolean;
  redirect_target_inactive: boolean;
  sitemap_excluded_indexable: boolean;
  migration_path_mismatch: boolean;
}

function baseProjection() {
  return sql`
    select r.id route_id,r.normalized_path path,r.kind,
      coalesce(r.product_id,r.category_id,r.brand_id) owner_id,
      r.target_route_id,r.status,m.indexable,t.kind target_kind,t.status target_status,
      greatest(r.updated_at,coalesce(m.updated_at,r.updated_at),coalesce(t.updated_at,r.updated_at)) updated_at,
      case
        when r.kind='product' then coalesce(p.active,false)
        when r.kind='category' then coalesce(c.status='active',false)
        when r.kind='brand' then coalesce(b.status='active',false)
        else null
      end owner_active,
      (r.kind<>'redirect' and m.route_id is null) missing_metadata,
      (r.kind<>'redirect' and r.status='active' and nullif(trim(m.title),'') is null) missing_title,
      (r.kind<>'redirect' and r.status='active' and nullif(trim(m.description),'') is null) missing_description
    from route_claim r
    left join seo_metadata m on m.route_id=r.id
    left join product p on p.id=r.product_id
    left join category c on c.id=r.category_id
    left join brand b on b.id=r.brand_id
    left join route_claim t on t.id=r.target_route_id
  `;
}
function healthProjection() {
  return sql`
    select q0.*,
      (
        q0.kind<>'redirect' and q0.status='active'
        and coalesce(q0.indexable,false) and not coalesce(q0.owner_active,false)
      ) indexability_visibility_mismatch,
      (
        q0.kind<>'redirect' and q0.status='active'
        and not coalesce(q0.owner_active,false)
      ) orphan_owner_route,
      (q0.kind='redirect' and q0.target_kind='redirect') redirect_chain,
      (
        q0.kind='redirect' and q0.status='active'
        and q0.target_status is distinct from 'active'
      ) redirect_target_inactive,
      (
        q0.kind<>'redirect' and coalesce(q0.indexable,false)
        and (q0.status<>'active' or not coalesce(q0.owner_active,false))
      ) sitemap_excluded_indexable,
      (
        (q0.kind='product' and q0.path not like '/product/%')
        or (q0.kind='category' and q0.path not like '/product-category/%')
        or (q0.kind='brand' and q0.path not like '/brand/%')
      ) migration_path_mismatch
    from (${baseProjection()}) q0
  `;
}

function issuePredicate(issue: SeoHealthIssueKind | 'all') {
  switch (issue) {
    case 'missing_metadata':
      return sql`q.missing_metadata`;
    case 'missing_title':
      return sql`q.missing_title`;
    case 'missing_description':
      return sql`q.missing_description`;
    case 'indexability_visibility_mismatch':
      return sql`q.indexability_visibility_mismatch`;
    case 'orphan_owner_route':
      return sql`q.orphan_owner_route`;
    case 'redirect_chain':
      return sql`q.redirect_chain`;
    case 'redirect_target_inactive':
      return sql`q.redirect_target_inactive`;
    case 'sitemap_excluded_indexable':
      return sql`q.sitemap_excluded_indexable`;
    case 'migration_path_mismatch':
      return sql`q.migration_path_mismatch`;
    case 'all':
      // Default health covers actionable technical failures only. Missing manual
      // overrides are editorial opportunities: the storefront renders fallback SEO.
      return sql`(
        q.missing_metadata or q.indexability_visibility_mismatch or q.orphan_owner_route
        or q.redirect_chain or q.redirect_target_inactive
        or q.sitemap_excluded_indexable or q.migration_path_mismatch
      )`;
  }
}

export function seoHealthIssues(row: SeoHealthRow): SeoHealthIssueKind[] {
  return seoHealthIssueKinds.filter((issue) => row[issue]);
}
export async function seoHealthPage(
  tx: TransactionContext,
  query: Record<string, unknown>,
  cursor: ReturnType<typeof cursorCodec>,
): Promise<Schemas['SeoHealthPage']> {
  const limit = typeof query['limit'] === 'number' ? Math.min(query['limit'], 100) : 25;
  const q = typeof query['q'] === 'string' ? query['q'].trim() : '';
  const kindInput = typeof query['kind'] === 'string' ? query['kind'] : 'all';
  if (!['all', 'product', 'category', 'brand', 'redirect'].includes(kindInput))
    throw new DomainError('ValidationError');
  const kind = kindInput as 'all' | SeoHealthRow['kind'];
  const issueInput = typeof query['issue'] === 'string' ? query['issue'] : 'all';
  if (issueInput !== 'all' && !seoHealthIssueKinds.includes(issueInput as SeoHealthIssueKind))
    throw new DomainError('ValidationError');
  const issue = issueInput as SeoHealthIssueKind | 'all';
  const position = cursor.decode(query['cursor']);

  const rows = (
    await sql<SeoHealthRow>`
      with q as (${healthProjection()})
      select * from q
      where ${issuePredicate(issue)}
        and (${q}='' or q.path ilike '%' || ${q} || '%')
        and (${kind}='all' or q.kind=${kind})
        ${
          position
            ? sql`and (q.updated_at,q.route_id)<(${position.sort}::timestamptz,${position.id}::uuid)`
            : sql``
        }
      order by q.updated_at desc,q.route_id desc
      limit ${limit + 1}
    `.execute(tx)
  ).rows;
  const visible = rows.slice(0, limit);
  const last = visible.at(-1);

  const summary = (
    await sql<{
      total_routes: number;
      routes_with_issues: number;
      missing_metadata: number;
      missing_title: number;
      missing_description: number;
      indexability_visibility_mismatch: number;
      orphan_owner_route: number;
      redirect_chain: number;
      redirect_target_inactive: number;
      sitemap_excluded_indexable: number;
      migration_path_mismatch: number;
    }>`
      with q as (${healthProjection()})
      select count(*)::int total_routes,
        count(*) filter (where ${issuePredicate('all')})::int routes_with_issues,
        count(*) filter (where q.missing_metadata)::int missing_metadata,
        count(*) filter (where q.missing_title)::int missing_title,
        count(*) filter (where q.missing_description)::int missing_description,
        count(*) filter (where q.indexability_visibility_mismatch)::int indexability_visibility_mismatch,
        count(*) filter (where q.orphan_owner_route)::int orphan_owner_route,
        count(*) filter (where q.redirect_chain)::int redirect_chain,
        count(*) filter (where q.redirect_target_inactive)::int redirect_target_inactive,
        count(*) filter (where q.sitemap_excluded_indexable)::int sitemap_excluded_indexable,
        count(*) filter (where q.migration_path_mismatch)::int migration_path_mismatch
      from q
    `.execute(tx)
  ).rows[0]!;
  return {
    summary: {
      totalRoutes: summary.total_routes,
      routesWithIssues: summary.routes_with_issues,
      missingMetadata: summary.missing_metadata,
      missingTitle: summary.missing_title,
      missingDescription: summary.missing_description,
      indexabilityMismatches: summary.indexability_visibility_mismatch,
      orphanOwnerRoutes: summary.orphan_owner_route,
      redirectChains: summary.redirect_chain,
      redirectTargetInactive: summary.redirect_target_inactive,
      sitemapInconsistencies: summary.sitemap_excluded_indexable,
      migrationExceptions: summary.migration_path_mismatch,
    },
    items: visible.map((row) => ({
      routeId: row.route_id,
      path: row.path,
      kind: row.kind,
      ownerId: row.owner_id,
      targetRouteId: row.target_route_id,
      status: row.status,
      indexable: row.indexable,
      ownerActive: row.owner_active,
      targetKind: row.target_kind,
      targetStatus: row.target_status,
      issues: seoHealthIssues(row),
      updatedAt: row.updated_at.toISOString(),
    })),
    pageInfo: {
      nextCursor:
        rows.length > limit && last
          ? cursor.encode({ id: last.route_id, sort: last.updated_at.toISOString() })
          : null,
      hasNextPage: rows.length > limit,
    },
  };
}
