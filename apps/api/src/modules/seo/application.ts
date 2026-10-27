import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { appendEvent, audit, value, type Schemas } from '../../foundation/records.js';
import { DomainError, requiredRow, requireVersion } from '../../foundation/domain-error.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
export type OwnerType = 'product' | 'category' | 'brand';
export interface RouteRecord {
  id: string;
  version: string;
  namespace_id: string;
  normalized_path: string;
  kind: OwnerType | 'redirect';
  owner_id: string | null;
  target_route_id: string | null;
  status: string;
}
export function productSlugFromTitle(title: string): string {
  const normalized = title
    .normalize('NFC')
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) - (digit >= '۰' ? 0x6f0 : 0x660)))
    .toLowerCase()
    .replace(/\p{M}+/gu, '')
    .replace(/\u200c+/gu, '-')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  const limited = [...normalized].slice(0, 160).join('').replace(/-$/g, '');
  return limited || 'product';
}
export function normalizeRoute(path: string): string {
  if (
    !path.startsWith('/') ||
    path.startsWith('//') ||
    Buffer.byteLength(path) > 2048 ||
    /[?#\\\u0000-\u001f\u007f]/.test(path) ||
    /%(2f|5c)/i.test(path)
  )
    throw new DomainError('ValidationError');
  let segments: string[];
  try {
    segments = path
      .replace(/\/$/, '')
      .slice(1)
      .split('/')
      .map((p) => decodeURIComponent(p).normalize('NFC'));
  } catch {
    throw new DomainError('ValidationError');
  }
  if (
    segments.length < 2 ||
    segments.some(
      (p) =>
        !p ||
        p === '.' ||
        p === '..' ||
        /[\/\\\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(p),
    ) ||
    !['product', 'product-category', 'brand'].includes(segments[0]!)
  )
    throw new DomainError('ValidationError');
  return (
    '/' +
    segments
      .map((s) =>
        encodeURIComponent(s).replace(
          /[!'()*]/g,
          (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase(),
        ),
      )
      .join('/') +
    '/'
  );
}
export async function routeRecord(tx: TransactionContext, id: string): Promise<RouteRecord> {
  return requiredRow(
    (
      await sql<RouteRecord>`select id,version,namespace_id,normalized_path,kind,coalesce(product_id,category_id,brand_id) as owner_id,target_route_id,status from route_claim where id=${id}`.execute(
        tx,
      )
    ).rows[0],
  );
}
export async function ownerRoute(
  tx: TransactionContext,
  type: OwnerType,
  id: string,
): Promise<RouteRecord | null> {
  return (
    (
      await sql<RouteRecord>`select id,version,namespace_id,normalized_path,kind,coalesce(product_id,category_id,brand_id) as owner_id,target_route_id,status
    from route_claim where ${sql.ref(type + '_id')}=${id}`.execute(tx)
    ).rows[0] ?? null
  );
}
export async function ownerRoutes(
  tx: TransactionContext,
  type: OwnerType,
  ids: string[],
): Promise<Map<string, RouteRecord>> {
  const rows = ids.length
    ? (
        await sql<RouteRecord>`select id,version,namespace_id,normalized_path,kind,${sql.ref(type + '_id')} as owner_id,target_route_id,status
    from route_claim where ${sql.ref(type + '_id')} in (${sql.join(ids)}) and status='active'`.execute(
          tx,
        )
      ).rows
    : [];
  return new Map(rows.map((r) => [r.owner_id!, r]));
}
export type SitemapKind = OwnerType;

async function sitemapTotal(tx: TransactionContext, kind: SitemapKind): Promise<number> {
  const row =
    kind === 'product'
      ? (
          await sql<{ total: number }>`select count(*)::int total
            from route_claim r
            join seo_metadata m on m.route_id=r.id and m.indexable
            join product p on p.id=r.product_id and p.active
            where r.status='active' and r.kind='product'`.execute(tx)
        ).rows[0]
      : kind === 'category'
        ? (
            await sql<{ total: number }>`select count(*)::int total
              from route_claim r
              join seo_metadata m on m.route_id=r.id and m.indexable
              join category c on c.id=r.category_id and c.status='active'
              where r.status='active' and r.kind='category'`.execute(tx)
          ).rows[0]
        : (
            await sql<{ total: number }>`select count(*)::int total
              from route_claim r
              join seo_metadata m on m.route_id=r.id and m.indexable
              join brand b on b.id=r.brand_id and b.status='active'
              where r.status='active' and r.kind='brand'`.execute(tx)
          ).rows[0];
  return row?.total ?? 0;
}

export async function sitemapCounts(tx: TransactionContext): Promise<Record<SitemapKind, number>> {
  return {
    product: await sitemapTotal(tx, 'product'),
    category: await sitemapTotal(tx, 'category'),
    brand: await sitemapTotal(tx, 'brand'),
  };
}

export async function sitemapRoutes(
  tx: TransactionContext,
  kind: SitemapKind,
  page: number,
  pageSize: number,
): Promise<{ total: number; paths: string[] }> {
  const total = await sitemapTotal(tx, kind);
  const pageCount = Math.ceil(total / pageSize);
  if (total === 0 || page > pageCount) throw new DomainError('ResourceNotFound');
  const offset = (page - 1) * pageSize;
  const rows =
    kind === 'product'
      ? (
          await sql<{ path: string }>`select r.normalized_path path
            from route_claim r
            join seo_metadata m on m.route_id=r.id and m.indexable
            join product p on p.id=r.product_id and p.active
            where r.status='active' and r.kind='product'
            order by r.normalized_path,r.id
            limit ${pageSize} offset ${offset}`.execute(tx)
        ).rows
      : kind === 'category'
        ? (
            await sql<{ path: string }>`select r.normalized_path path
              from route_claim r
              join seo_metadata m on m.route_id=r.id and m.indexable
              join category c on c.id=r.category_id and c.status='active'
              where r.status='active' and r.kind='category'
              order by r.normalized_path,r.id
              limit ${pageSize} offset ${offset}`.execute(tx)
          ).rows
        : (
            await sql<{ path: string }>`select r.normalized_path path
              from route_claim r
              join seo_metadata m on m.route_id=r.id and m.indexable
              join brand b on b.id=r.brand_id and b.status='active'
              where r.status='active' and r.kind='brand'
              order by r.normalized_path,r.id
              limit ${pageSize} offset ${offset}`.execute(tx)
          ).rows;
  return { total, paths: rows.map((row) => row.path) };
}

export async function lockNamespaces(tx: TransactionContext): Promise<void> {
  await sql`select id from route_namespace order by id for update`.execute(tx);
}
export async function findRoute(tx: TransactionContext, path: string): Promise<RouteRecord> {
  return requiredRow(
    (
      await sql<RouteRecord>`select id,version,namespace_id,normalized_path,kind,coalesce(product_id,category_id,brand_id) as owner_id,target_route_id,status
    from route_claim where normalized_path=${normalizeRoute(path)} and status='active'`.execute(tx)
    ).rows[0],
  );
}
export async function routeAdmin(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['RouteAdmin']> {
  const row = await routeRecord(tx, id);
  return {
    id: row.id,
    version: row.version,
    namespaceId: row.namespace_id,
    path: row.normalized_path,
    kind: row.kind === 'redirect' ? 'redirect' : 'entity',
    ownerId: row.owner_id,
    targetRouteId: row.target_route_id,
    status: row.status as 'active' | 'retired',
  };
}
export async function productPathFromTitle(
  tx: TransactionContext,
  namespaceId: string,
  title: string,
  productId: string,
): Promise<string> {
  requiredRow(
    (
      await sql<{
        id: string;
      }>`select id from route_namespace where id=${namespaceId} and locale='fa' for update`.execute(
        tx,
      )
    ).rows[0],
  );
  const base = productSlugFromTitle(title);
  const compactId = productId.replaceAll('-', '');
  const candidates = [base, base + '-' + compactId.slice(0, 8), base + '-' + compactId];
  for (const slug of candidates) {
    const path = '/product/' + slug + '/';
    const normalized = normalizeRoute(path);
    const exists = (
      await sql<{
        id: string;
      }>`select id from route_claim where namespace_id=${namespaceId} and normalized_path=${normalized} limit 1`.execute(
        tx,
      )
    ).rows[0];
    if (!exists) return path;
  }
  throw new DomainError('Conflict', { reasonCode: 'ProductRouteUnavailable' });
}
export async function reserveRoute(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['RouteReserve'],
): Promise<Schemas['RouteAdmin']> {
  const path = normalizeRoute(input.path);
  const prefix = { product: '/product/', category: '/product-category/', brand: '/brand/' }[
    input.ownerType
  ];
  if (!path.startsWith(prefix)) throw new DomainError('ValidationError');
  requiredRow(
    (
      await sql<{
        id: string;
      }>`select id from route_namespace where id=${input.namespaceId} and locale='fa' for update`.execute(
        tx,
      )
    ).rows[0],
  );
  const id = randomUUID();
  await sql`insert into route_claim(id,namespace_id,normalized_path,original_path,kind,${sql.id(input.ownerType + '_id')},status,created_by,updated_by)
    values(${id},${input.namespaceId},${path},${input.path},${input.ownerType},${input.ownerId},'active',${actor.principalId},${actor.principalId})`.execute(
    tx,
  );
  await sql`insert into seo_metadata(id,route_id,indexable,canonical_mode,created_by,updated_by) values(${randomUUID()},${id},true,'self',${actor.principalId},${actor.principalId})`.execute(
    tx,
  );
  await audit(tx, actor, 'seo.route.reserve', 'RouteClaim', id, ['path'], input.reason);
  await appendEvent(tx, actor, 'seo.route.changed.v1', 'RouteClaim', id, '1', {
    routeId: id,
    routeVersion: '1',
    operationId: actor.operationId,
  });
  return routeAdmin(tx, id);
}
const seoHtmlEntities: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  zwnj: '‌',
};

function seoPlainText(value: string): string {
  return value
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:nbsp|amp|lt|gt|quot|apos|zwnj);|&#(?:x[0-9a-f]+|[0-9]+);/gi, (entity) => {
      if (!entity.startsWith('&#'))
        return seoHtmlEntities[entity.slice(1, -1).toLowerCase()] ?? ' ';
      const hex = entity[2]?.toLowerCase() === 'x';
      const code = Number.parseInt(entity.slice(hex ? 3 : 2, -1), hex ? 16 : 10);
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

export function effectiveSeoDescription(
  kind: RouteRecord['kind'],
  title: string,
  description: string | null,
): string {
  const source = seoPlainText(description ?? '');
  const fallback =
    kind === 'product'
      ? `قیمت، مشخصات و اطلاعات ${title} را در دارومارکت مشاهده کنید.`
      : kind === 'category'
        ? `محصولات دسته‌بندی ${title} را در دارومارکت مشاهده کنید.`
        : `محصولات برند ${title} را در دارومارکت مشاهده کنید.`;
  return [...(source || fallback)].slice(0, 160).join('').trim();
}

export async function seoView(
  tx: TransactionContext,
  route: RouteRecord,
  title: string,
  description: string | null,
  visible: boolean,
): Promise<Schemas['SeoView']> {
  const row = requiredRow(
    (
      await sql<{
        title: string | null;
        description: string | null;
        indexable: boolean;
      }>`select title,description,indexable from seo_metadata where route_id=${route.id}`.execute(
        tx,
      )
    ).rows[0],
  );
  return {
    routeId: route.id,
    path: route.normalized_path,
    canonicalPath: route.normalized_path,
    title: row.title?.trim() || title + ' | Daromarket',
    description: effectiveSeoDescription(route.kind, title, row.description?.trim() || description),
    indexable: visible && row.indexable,
  };
}
export async function metadataAdmin(
  tx: TransactionContext,
  route: RouteRecord,
  title: string,
  description: string | null,
  visible: boolean,
): Promise<Schemas['MetadataAdmin']> {
  const row = requiredRow(
    (
      await sql<{
        id: string;
        version: string;
      }>`select id,version from seo_metadata where route_id=${route.id}`.execute(tx)
    ).rows[0],
  );
  return {
    ...(await seoView(tx, route, title, description, visible)),
    metadataId: row.id,
    metadataVersion: row.version,
    canonicalMode: 'self',
    canonicalRouteId: null,
  };
}
export async function updateMetadata(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['MetadataWrite'],
): Promise<void> {
  const row = requiredRow(
    (
      await sql<{
        version: string;
      }>`select version from seo_metadata where route_id=${id} for update`.execute(tx)
    ).rows[0],
  );
  requireVersion(row.version, expected);
  await sql`update seo_metadata set title=${input.title?.trim() || null},description=${input.description?.trim() || null},indexable=${input.indexable},version=version+1,updated_at=now(),updated_by=${actor.principalId} where route_id=${id}`.execute(
    tx,
  );
  await audit(
    tx,
    actor,
    'seo.metadata.update',
    'RouteClaim',
    id,
    ['title', 'description', 'indexable'],
    input.reason,
  );
}
export async function changeSlug(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['SlugChange'],
): Promise<Schemas['RouteAdmin']> {
  const before = await routeRecord(tx, id);
  requireVersion(before.version, expected);
  if (before.kind === 'redirect') throw new DomainError('InvalidStateTransition');
  const next = normalizeRoute(input.newPath);
  if (next.split('/')[1] !== before.normalized_path.split('/')[1])
    throw new DomainError('ValidationError');
  await sql`update route_claim set normalized_path=${next},original_path=${input.newPath},version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=${actor.serviceCode} where id=${id}`.execute(
    tx,
  );
  await sql`insert into route_claim(id,namespace_id,normalized_path,original_path,kind,target_route_id,status,created_by,updated_by)
    values(${randomUUID()},${before.namespace_id},${before.normalized_path},${before.normalized_path},'redirect',${id},'active',${actor.principalId},${actor.principalId})`.execute(
    tx,
  );
  await sql`insert into route_history(id,route_id,operation_id,previous_path,next_path,reason,actor_principal_id,request_id)
    values(${randomUUID()},${id},${actor.operationId},${before.normalized_path},${next},${input.reason},${actor.principalId},${actor.requestId})`.execute(
    tx,
  );
  await audit(tx, actor, 'seo.slug.change', 'RouteClaim', id, ['path'], input.reason);
  await appendEvent(
    tx,
    actor,
    'seo.route.changed.v1',
    'RouteClaim',
    id,
    (BigInt(before.version) + 1n).toString(),
    {
      routeId: id,
      routeVersion: (BigInt(before.version) + 1n).toString(),
      operationId: actor.operationId,
    },
  );
  return routeAdmin(tx, id);
}
export async function namespaces(tx: TransactionContext): Promise<Schemas['RouteNamespaceView']> {
  return {
    items: await value(
      tx,
      sql`select coalesce(jsonb_agg(jsonb_build_object('id',id,'version',version::text,'hostScope',host_scope,'locale',locale)),'[]'::jsonb) as value from route_namespace`,
    ),
  };
}
export async function provisionNamespace(tx: TransactionContext, origin: string): Promise<void> {
  await sql`insert into route_namespace(id,host_scope,locale,normalization_version) values(${randomUUID()},${origin},'fa','route-path-v1') on conflict(host_scope,locale) do nothing`.execute(
    tx,
  );
}

export async function controlCenter(
  tx: TransactionContext,
  query: Record<string, unknown>,
  cursor: ReturnType<typeof import('../../foundation/cursor.js').cursorCodec>,
): Promise<Schemas['SeoControlPage']> {
  const position = cursor.decode(query['cursor']);
  const limit = typeof query['limit'] === 'number' ? Math.min(query['limit'], 100) : 25;
  const q = typeof query['q'] === 'string' ? query['q'].trim() : '';
  const kind = typeof query['kind'] === 'string' ? query['kind'] : 'all';
  const rows = (
    await sql<{
      route_id: string;
      route_version: string;
      path: string;
      kind: string;
      owner_id: string | null;
      target_route_id: string | null;
      status: string;
      metadata_version: string | null;
      title: string | null;
      description: string | null;
      indexable: boolean | null;
      updated_at: Date;
    }>`select r.id route_id,r.version::text route_version,r.normalized_path path,r.kind,
      coalesce(r.product_id,r.category_id,r.brand_id) owner_id,r.target_route_id,r.status,
      m.version::text metadata_version,m.title,m.description,m.indexable,r.updated_at
      from route_claim r left join seo_metadata m on m.route_id=r.id
      where (${q}='' or r.normalized_path ilike '%' || ${q} || '%')
        and (${kind}='all' or r.kind=${kind})
        ${position ? sql`and (r.updated_at,r.id)<(${position.sort}::timestamptz,${position.id}::uuid)` : sql``}
      order by r.updated_at desc,r.id desc limit ${limit + 1}`.execute(tx)
  ).rows;
  const visible = rows.slice(0, limit);
  const last = visible.at(-1);
  const hasNextPage = rows.length > limit;
  const totals = (
    await sql<{
      total: number;
      active: number;
      redirects: number;
      indexable: number;
      missing_metadata: number;
    }>`
      select count(*)::int total,
        count(*) filter (where r.status='active')::int active,
        count(*) filter (where r.kind='redirect')::int redirects,
        count(*) filter (where m.indexable=true and r.status='active')::int indexable,
        count(*) filter (where r.kind<>'redirect' and r.status='active'
          and (nullif(trim(m.title),'') is null or nullif(trim(m.description),'') is null))::int missing_metadata
      from route_claim r left join seo_metadata m on m.route_id=r.id
    `.execute(tx)
  ).rows[0] ?? { total: 0, active: 0, redirects: 0, indexable: 0, missing_metadata: 0 };
  return {
    items: visible.map((row) => ({
      routeId: row.route_id,
      routeVersion: row.route_version,
      path: row.path,
      kind: row.kind as 'product' | 'category' | 'brand' | 'redirect',
      ownerId: row.owner_id,
      targetRouteId: row.target_route_id,
      status: row.status as 'active' | 'retired',
      metadataVersion: row.metadata_version,
      title: row.title,
      description: row.description,
      indexable: row.indexable,
      metadataComplete:
        row.kind === 'redirect' || (Boolean(row.title?.trim()) && Boolean(row.description?.trim())),
    })),
    total: totals.total,
    active: totals.active,
    redirects: totals.redirects,
    indexable: totals.indexable,
    missingMetadata: totals.missing_metadata,
    pageInfo: {
      nextCursor:
        hasNextPage && last
          ? cursor.encode({ id: last.route_id, sort: last.updated_at.toISOString() })
          : null,
      hasNextPage,
    },
  };
}
