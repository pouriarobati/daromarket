import { sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import type { TransactionContext } from '../../foundation/transaction.js';
import { DomainError, requiredRow } from '../../foundation/domain-error.js';

export const SEARCH_NORMALIZATION_VERSION = 'fa-search-v1' as const;

function prefixPattern(value: string): string {
  return value.replace(/[!%_]/g, (character) => '!' + character) + '%';
}

export function normalizePersian(input: string): { primary: string; alternate: string } {
  if (
    input.length > 50000 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(input)
  )
    throw new DomainError('ValidationError');
  const primary = input
    .normalize('NFC')
    .replaceAll('ي', 'ی')
    .replaceAll('ك', 'ک')
    .replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) - (digit >= '۰' ? 0x6f0 : 0x660)))
    .replace(/[A-Z]/g, (c) => c.toLowerCase())
    .replace(/\s+/gu, ' ')
    .trim();
  return { primary, alternate: primary.replaceAll('\u200c', ' ').replace(/\s+/gu, ' ').trim() };
}
export async function discoveryBarrier(tx: TransactionContext): Promise<void> {
  requiredRow(
    (
      await sql<{
        id: string;
      }>`select id from search_control where scope_code='public' for share`.execute(tx)
    ).rows[0],
  );
}
export async function projectProduct(
  tx: TransactionContext,
  input: {
    id: string;
    version: string;
    title: string;
    terms: string;
    routeId: string;
    visible: boolean;
    sourceVersions: Record<string, unknown>;
  },
): Promise<void> {
  const control = requiredRow(
    (
      await sql<{
        active_generation_id: string;
        building_generation_id: string | null;
      }>`select active_generation_id,building_generation_id from search_control where scope_code='public'`.execute(
        tx,
      )
    ).rows[0],
  );
  const title = normalizePersian(input.title),
    terms = normalizePersian(input.terms);
  await sql`insert into search_document(generation_id,resource_kind,resource_id,source_revision_vector,title_normalized,terms_normalized,terms_alternate,document_vector,route_id,visible)
    values(${control.active_generation_id},'product',${input.id},${JSON.stringify(input.sourceVersions)}::jsonb,${title.primary},${terms.primary},${terms.alternate},to_tsvector('simple',${terms.alternate}),${input.routeId},${input.visible})
    on conflict(generation_id,resource_kind,resource_id) do update set source_revision_vector=excluded.source_revision_vector,title_normalized=excluded.title_normalized,
    terms_normalized=excluded.terms_normalized,terms_alternate=excluded.terms_alternate,document_vector=excluded.document_vector,route_id=excluded.route_id,visible=excluded.visible`.execute(
    tx,
  );
  if (control.building_generation_id)
    await sql`insert into search_dirty_key(generation_id,resource_kind,resource_id,change_version)
    values(${control.building_generation_id},'product',${input.id},1) on conflict(generation_id,resource_kind,resource_id)
    do update set change_version=search_dirty_key.change_version+1,changed_at=now()`.execute(tx);
}

export async function searchProductIds(
  tx: TransactionContext,
  input: string,
  page: number,
  pageSize: number,
  sort?: 'priceAsc' | 'priceDesc',
  brandId?: string,
): Promise<{
  normalizedQuery: string;
  total: number;
  ids: string[];
  brandCounts: Array<{ brandId: string; count: number }>;
  queryState: 'results' | 'no_results' | 'empty';
}> {
  if ([...input].length > 200) throw new DomainError('ValidationError');
  const normalized = normalizePersian(input);
  if (!normalized.primary) {
    if (page !== 1) throw new DomainError('ResourceNotFound');
    return { normalizedQuery: '', total: 0, ids: [], brandCounts: [], queryState: 'empty' };
  }
  const control = (
    await sql<{ active_generation_id: string; normalization_version: string; state: string }>`
      select sc.active_generation_id,sg.normalization_version,sg.state
      from search_control sc join search_generation sg on sg.id=sc.active_generation_id
      where sc.scope_code='public'`.execute(tx)
  ).rows[0];
  if (
    !control ||
    control.state !== 'active' ||
    control.normalization_version !== SEARCH_NORMALIZATION_VERSION
  )
    throw new DomainError('ServiceUnavailable');

  const titlePrefix = prefixPattern(normalized.primary);
  const basePredicate = sql`sd.generation_id=${control.active_generation_id}
    and sd.resource_kind='product' and sd.visible
    and p.status='published' and r.status='active' and r.kind='product' and r.product_id=p.id
    and (
      sd.title_normalized=${normalized.primary}
      or sd.title_normalized like ${titlePrefix} escape '!'
      or sd.document_vector @@ plainto_tsquery('simple',${normalized.alternate})
    )`;
  const predicate = brandId ? sql`${basePredicate} and p.brand_id=${brandId}` : basePredicate;
  const brandRows = (
    await sql<{ brand_id: string; count: number }>`select p.brand_id,count(*)::int count
      from search_document sd
      join product p on p.id=sd.resource_id
      join route_claim r on r.id=sd.route_id
      join brand b on b.id=p.brand_id and b.status='active'
      where ${basePredicate} and p.brand_id is not null
      group by p.brand_id order by p.brand_id limit 101`.execute(tx)
  ).rows;
  if (brandRows.length > 100) throw new DomainError('ServiceUnavailable');
  const brandCounts = brandRows.map((row) => ({ brandId: row.brand_id, count: row.count }));
  const total = (
    await sql<{ total: number }>`select count(*)::int total
      from search_document sd
      join product p on p.id=sd.resource_id
      join route_claim r on r.id=sd.route_id
      where ${predicate}`.execute(tx)
  ).rows[0]!.total;
  const pageCount = Math.ceil(total / pageSize);
  if (page > Math.max(1, pageCount)) throw new DomainError('ResourceNotFound');
  if (!total)
    return {
      normalizedQuery: normalized.primary,
      total: 0,
      ids: [],
      brandCounts,
      queryState: 'no_results',
    };

  const priceJoin = sort
    ? sql`left join lateral (
        select min(pp.selling_minor) sort_price
        from sku s
        join price_timeline pt on pt.sku_id=s.id
        join price_period pp on pp.revision_id=pt.selected_revision_id
          and pp.valid_from<=now() and (pp.valid_to is null or pp.valid_to>now())
        where s.product_id=p.id and s.status='enabled'
      ) current_price on true`
    : sql``;
  const order =
    sort === 'priceAsc'
      ? sql`current_price.sort_price asc nulls last,sd.resource_id asc`
      : sort === 'priceDesc'
        ? sql`current_price.sort_price desc nulls last,sd.resource_id asc`
        : sql`case
          when sd.title_normalized=${normalized.primary} then 0
          when sd.title_normalized like ${titlePrefix} escape '!' then 1
          else 2
        end,
        ts_rank_cd(sd.document_vector,plainto_tsquery('simple',${normalized.alternate})) desc,
        sd.resource_id`;
  const ids = (
    await sql<{ id: string }>`select sd.resource_id id
      from search_document sd
      join product p on p.id=sd.resource_id
      join route_claim r on r.id=sd.route_id
      ${priceJoin}
      where ${predicate}
      order by ${order}
      limit ${pageSize} offset ${(page - 1) * pageSize}`.execute(tx)
  ).rows.map((row) => row.id);
  return { normalizedQuery: normalized.primary, total, ids, brandCounts, queryState: 'results' };
}

export async function provisionSearch(tx: TransactionContext): Promise<void> {
  const id = randomUUID();
  const exists = await sql`select id from search_control where scope_code='public'`.execute(tx);
  if (exists.rows.length) return;
  await sql`insert into search_generation(id,normalization_version,schema_version,state,activated_at) values(${id},${SEARCH_NORMALIZATION_VERSION},1,'active',now())`.execute(
    tx,
  );
  await sql`insert into search_control(id,scope_code,active_generation_id) values(${randomUUID()},'public',${id})`.execute(
    tx,
  );
}
