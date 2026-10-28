import { sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import type { TransactionContext } from '../../foundation/transaction.js';
import { DomainError, requiredRow } from '../../foundation/domain-error.js';
import { storefrontEffectiveProductPriceExpr } from '../promotion/effective-price.js';

export const SEARCH_NORMALIZATION_VERSION = 'fa-search-v1' as const;
export const SEARCH_RELEVANCE_VERSION = 'fa-relevance-v3' as const;

function prefixPattern(value: string): string {
  return value.replace(/[!%_]/g, (character) => '!' + character) + '%';
}

export function typoToleranceProfile(value: string): {
  enabled: boolean;
  wordSimilarity: number;
  wholeSimilarity: number;
} {
  const length = [...value.replace(/\s+/gu, '')].length;
  if (length < 5) return { enabled: false, wordSimilarity: 1, wholeSimilarity: 1 };
  if (length === 5) return { enabled: true, wordSimilarity: 0.68, wholeSimilarity: 0.24 };
  if (length <= 7) return { enabled: true, wordSimilarity: 0.5, wholeSimilarity: 0.16 };
  if (length <= 10) return { enabled: true, wordSimilarity: 0.46, wholeSimilarity: 0.14 };
  return { enabled: true, wordSimilarity: 0.42, wholeSimilarity: 0.12 };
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
// Search-only equivalences, separate from the versioned stored normalizer.
// Keep these mappings identical to migration 0075's expression indexes.
export function foldPersianForSearch(input: string): string {
  return normalizePersian(input)
    .primary.replace(/[آأإٱ]/gu, 'ا')
    .replaceAll('ى', 'ی')
    .replace(/[ـًٌٍَُِّْٰ]/gu, '');
}

/**
 * Indexed lexeme-prefix search for incomplete Persian words (for example اه → اهن).
 * Keep punctuation/operator characters out of tsquery; the entire payload is still
 * bound as a SQL parameter. Never enable one-letter or unbounded wildcard searches.
 */
export function productTokenPrefixQuery(query: string): string | null {
  const parts = foldPersianForSearch(query).split(/\s+/u);
  if (
    parts.length > 6 ||
    parts.some((part) => !/^[\p{L}\p{N}]+$/u.test(part)) ||
    parts.some((part) => [...part].length < 2 || [...part].length > 40)
  )
    return null;
  const last = parts.at(-1);
  if (!last) return null;
  return [...parts.slice(0, -1), last + ':*'].join(' & ');
}

function foldedSearchText(column: ReturnType<typeof sql.ref>) {
  return sql`translate(${column}, 'آأإٱيكى۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩ـًٌٍَُِّْٰ', 'اااایکی01234567890123456789')`;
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
  sort?: 'priceAsc' | 'priceDesc' | 'newest' | 'bestSelling',
  brandId?: string,
  categoryId?: string,
  minPriceIrr?: string,
  maxPriceIrr?: string,
  inStockOnly = false,
): Promise<{
  normalizedQuery: string;
  total: number;
  ids: string[];
  brandCounts: Array<{ brandId: string; count: number }>;
  categoryCounts: Array<{ categoryId: string; count: number }>;
  queryState: 'results' | 'no_results' | 'empty';
  filters: {
    minPriceIrr: string | null;
    maxPriceIrr: string | null;
    inStockCount: number;
  };
}> {
  if ([...input].length > 200) throw new DomainError('ValidationError');
  for (const value of [minPriceIrr, maxPriceIrr])
    if (value !== undefined && !/^[0-9]{1,38}$/.test(value))
      throw new DomainError('ValidationError');
  if (
    minPriceIrr !== undefined &&
    maxPriceIrr !== undefined &&
    BigInt(minPriceIrr) > BigInt(maxPriceIrr)
  )
    throw new DomainError('ValidationError');

  const normalized = normalizePersian(input);
  // Fold on reads to remain compatible with the active fa-search-v1 generation.
  const matched = foldPersianForSearch(normalized.primary);
  const matchedAlternate = foldPersianForSearch(normalized.alternate);
  const typo = typoToleranceProfile(matched);
  // Preserve the expression-index path for short searches, especially two-letter prefixes.
  const precomputeFuzzy = typo.enabled;
  const foldedTitle = precomputeFuzzy
    ? sql.ref('sd.folded_title')
    : foldedSearchText(sql.ref('sd.title_normalized'));
  const foldedTerms = precomputeFuzzy
    ? sql.ref('sd.folded_terms')
    : foldedSearchText(sql.ref('sd.terms_alternate'));
  const foldedVector = precomputeFuzzy
    ? sql.ref('sd.folded_vector')
    : sql`to_tsvector('simple',${foldedTerms})`;
  if (!normalized.primary) {
    if (page !== 1) throw new DomainError('ResourceNotFound');
    return {
      normalizedQuery: '',
      total: 0,
      ids: [],
      brandCounts: [],
      categoryCounts: [],
      queryState: 'empty',
      filters: { minPriceIrr: null, maxPriceIrr: null, inStockCount: 0 },
    };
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

  const titlePrefix = prefixPattern(matched);
  const tokenPrefix = productTokenPrefixQuery(normalized.alternate);
  const tokenPrefixPredicate = tokenPrefix
    ? sql`${foldedVector} @@ to_tsquery('simple',${tokenPrefix})`
    : sql`false`;
  const typoWordScore = precomputeFuzzy
    ? sql.ref('sd.word_score')
    : sql`greatest(
        word_similarity(${matched},${foldedTitle}),
        word_similarity(${matchedAlternate},${foldedTerms})
      )`;
  const typoWholeScore = precomputeFuzzy
    ? sql.ref('sd.whole_score')
    : sql`greatest(
        similarity(${foldedTitle},${matched}),
        similarity(${foldedTerms},${matchedAlternate})
      )`;
  const typoPredicate = typo.enabled
    ? sql`${typoWordScore}>=${typo.wordSimilarity} and ${typoWholeScore}>=${typo.wholeSimilarity}`
    : sql`false`;
  const basePredicate = sql`sd.generation_id=${control.active_generation_id}
    and sd.resource_kind='product' and sd.visible
    and p.active and r.status='active' and r.kind='product' and r.product_id=p.id
    and (
      ${foldedTitle}=${matched}
      or ${foldedTitle} like ${titlePrefix} escape '!'
      or ${foldedVector} @@ plainto_tsquery('simple',${matchedAlternate})
      or ${tokenPrefixPredicate}
      or (${typoPredicate})
    )`;
  const priceExpr = storefrontEffectiveProductPriceExpr();
  const inStock = sql`exists(
    select 1 from sku s
    join inventory_account ia on ia.sku_id=s.id
    join stock_location sl on sl.id=ia.stock_location_id and sl.status='active'
    where s.product_id=p.id and s.status='enabled' and ia.on_hand-ia.reserved>0
  )`;
  const selectedPrice = (alias: 'b') =>
    minPriceIrr !== undefined && maxPriceIrr !== undefined
      ? sql`${sql.ref(alias + '.price_irr')} between ${minPriceIrr} and ${maxPriceIrr}`
      : minPriceIrr !== undefined
        ? sql`${sql.ref(alias + '.price_irr')}>=${minPriceIrr}`
        : maxPriceIrr !== undefined
          ? sql`${sql.ref(alias + '.price_irr')}<=${maxPriceIrr}`
          : sql`true`;
  const selectedStock = (alias: 'b') =>
    inStockOnly ? sql`${sql.ref(alias + '.in_stock')}` : sql`true`;
  const selectedBrand = (alias: 'b') =>
    brandId ? sql`${sql.ref(alias + '.brand_id')}=${brandId}` : sql`true`;
  const selectedCategory = (alias: 'b') =>
    categoryId
      ? sql`exists(
          select 1 from product_category pc
          join category c on c.id=pc.category_id and c.status='active'
          where pc.product_id=${sql.ref(alias + '.product_id')}
            and (c.id=${categoryId} or c.parent_id=${categoryId})
        )`
      : sql`true`;

  const pageOrder =
    sort === 'priceAsc'
      ? sql`b.price_irr asc nulls last,b.product_id asc`
      : sort === 'priceDesc'
        ? sql`b.price_irr desc nulls last,b.product_id asc`
        : sort === 'newest'
          ? sql`b.created_at desc,b.product_id desc`
          : sort === 'bestSelling'
            ? sql`recent_sales.sold_units desc,b.updated_at desc,b.product_id desc`
            : sql`b.relevance_class asc,b.in_stock desc,b.relevance_score desc,b.product_id`;
  const salesJoin =
    sort === 'bestSelling'
      ? sql`left join lateral (
          select coalesce(sum(ol.quantity),0)::bigint sold_units
          from commerce_order_line ol
          join commerce_order o on o.id=ol.order_id
          where ol.product_id=b.product_id and o.payment_status='paid'
            and o.status<>'cancelled' and o.created_at>=now()-interval '30 days'
        ) recent_sales on true`
      : sql``;

  const row = (
    await sql<{
      min_price: string | null;
      max_price: string | null;
      in_stock_count: number;
      brand_counts: Array<{ brandId: string; count: number }>;
      category_counts: Array<{ categoryId: string; count: number }>;
      total: number;
      ids: string[];
    }>`
      with
      ${
        precomputeFuzzy
          ? sql`
        indexed as materialized (
          select
            sd.generation_id,sd.resource_kind,sd.visible,sd.resource_id,sd.route_id,
            ${foldedSearchText(sql.ref('sd.title_normalized'))} folded_title,
            ${foldedSearchText(sql.ref('sd.terms_alternate'))} folded_terms,
            to_tsvector('simple',${foldedSearchText(sql.ref('sd.terms_alternate'))}) folded_vector
          from search_document sd
          where sd.generation_id=${control.active_generation_id}
            and sd.resource_kind='product' and sd.visible
        ),
        -- Compute the expensive whole-string scores only for rows that can
        -- match an exact, prefix, lexeme or fuzzy predicate. The cheap-match
        -- branches mirror basePredicate to preserve totals, ranking and facets.
        word_candidates as materialized (
          select sd.*,
            greatest(
              word_similarity(${matched},sd.folded_title),
              word_similarity(${matchedAlternate},sd.folded_terms)
            ) word_score
          from indexed sd
        ),
        candidates as materialized (
          select sd.*,
            greatest(
              similarity(sd.folded_title,${matched}),
              similarity(sd.folded_terms,${matchedAlternate})
            ) whole_score
          from word_candidates sd
          where sd.word_score>=${typo.wordSimilarity}
            or sd.folded_title=${matched}
            or sd.folded_title like ${titlePrefix} escape '!'
            or sd.folded_vector @@ plainto_tsquery('simple',${matchedAlternate})
            or ${tokenPrefixPredicate}
        ),
      `
          : sql``
      }
      base as materialized (
        select
          sd.resource_id product_id,
          p.brand_id,
          p.created_at,
          p.updated_at,
          (${priceExpr})::numeric price_irr,
          (${inStock}) in_stock,
          case
            when ${foldedTitle}=${matched} then 0
            when ${foldedTitle} like ${titlePrefix} escape '!' then 1
            when ${foldedVector} @@ plainto_tsquery('simple',${matchedAlternate}) then 2
            when ${tokenPrefixPredicate} then 3
            else 4
          end relevance_class,
          greatest(
            ts_rank_cd(
              ${foldedVector},
              plainto_tsquery('simple',${matchedAlternate})
            )::double precision,
            ${typoWordScore}::double precision,
            ${typoWholeScore}::double precision
          ) relevance_score
        from ${precomputeFuzzy ? sql`candidates sd` : sql`search_document sd`}
        join product p on p.id=sd.resource_id
        join route_claim r on r.id=sd.route_id
        where ${basePredicate}
      ),
      selected as materialized (
        select b.*
        from base b
        where ${selectedPrice('b')}
          and ${selectedStock('b')}
          and ${selectedBrand('b')}
          and ${selectedCategory('b')}
      ),
      brand_facets as (
        select b.brand_id,count(*)::int count
        from base b
        join brand brand_owner on brand_owner.id=b.brand_id and brand_owner.status='active'
        where ${selectedPrice('b')}
          and ${selectedStock('b')}
          and ${selectedCategory('b')}
          and b.brand_id is not null
        group by b.brand_id
        order by count(*) desc,b.brand_id
        limit 100
      ),
      category_membership as (
        select b.product_id,pc.category_id
        from base b
        join product_category pc on pc.product_id=b.product_id
        where ${selectedPrice('b')}
          and ${selectedStock('b')}
          and ${selectedBrand('b')}
        union
        select b.product_id,c.parent_id
        from base b
        join product_category pc on pc.product_id=b.product_id
        join category c on c.id=pc.category_id
        where c.parent_id is not null
          and ${selectedPrice('b')}
          and ${selectedStock('b')}
          and ${selectedBrand('b')}
      ),
      category_facets as (
        select cm.category_id,count(distinct cm.product_id)::int count
        from category_membership cm
        join category category_owner
          on category_owner.id=cm.category_id and category_owner.status='active'
        group by cm.category_id
        order by count(distinct cm.product_id) desc,cm.category_id
        limit 100
      )
      select
        (
          select min(b.price_irr)::text
          from base b
          where ${selectedStock('b')}
            and ${selectedBrand('b')}
            and ${selectedCategory('b')}
        ) min_price,
        (
          select max(b.price_irr)::text
          from base b
          where ${selectedStock('b')}
            and ${selectedBrand('b')}
            and ${selectedCategory('b')}
        ) max_price,
        (
          select count(*)::int
          from base b
          where ${selectedPrice('b')}
            and b.in_stock
            and ${selectedBrand('b')}
            and ${selectedCategory('b')}
        ) in_stock_count,
        coalesce(
          (
            select jsonb_agg(
              jsonb_build_object('brandId',brand_id,'count',count)
              order by brand_id
            )
            from brand_facets
          ),
          '[]'::jsonb
        ) brand_counts,
        coalesce(
          (
            select jsonb_agg(
              jsonb_build_object('categoryId',category_id,'count',count)
              order by category_id
            )
            from category_facets
          ),
          '[]'::jsonb
        ) category_counts,
        (select count(*)::int from selected) total,
        array(
          select b.product_id
          from selected b
          ${salesJoin}
          order by ${pageOrder}
          limit ${pageSize}
          offset ${(page - 1) * pageSize}
        ) ids
    `.execute(tx)
  ).rows[0];
  if (!row) throw new Error('Search discovery row missing');
  if (row.brand_counts.length > 100 || row.category_counts.length > 100)
    throw new DomainError('ServiceUnavailable');

  const pageCount = Math.ceil(row.total / pageSize);
  if (page > Math.max(1, pageCount)) throw new DomainError('ResourceNotFound');
  const brandCounts = row.brand_counts;
  const categoryCounts = row.category_counts;
  if (!row.total)
    return {
      normalizedQuery: normalized.primary,
      total: 0,
      ids: [],
      brandCounts,
      categoryCounts,
      queryState: 'no_results',
      filters: {
        minPriceIrr: row.min_price,
        maxPriceIrr: row.max_price,
        inStockCount: row.in_stock_count,
      },
    };

  return {
    normalizedQuery: normalized.primary,
    total: row.total,
    ids: row.ids,
    brandCounts,
    categoryCounts,
    queryState: 'results',
    filters: {
      minPriceIrr: row.min_price,
      maxPriceIrr: row.max_price,
      inStockCount: row.in_stock_count,
    },
  };
}

/** Catalog-derived discovery terms, never user search history. */
export async function topSearchKeywords(tx: TransactionContext): Promise<{ keywords: string[] }> {
  const rows = (
    await sql<{ name: string }>`
    select c.name from category c
    join product_category pc on pc.category_id=c.id
    join product p on p.id=pc.product_id and p.active
    join search_control sc on sc.scope_code='public'
    join search_document sd on sd.generation_id=sc.active_generation_id
      and sd.resource_kind='product' and sd.resource_id=p.id and sd.visible
    join route_claim r on r.category_id=c.id and r.kind='category' and r.status='active'
    where c.status='active'
    group by c.id,c.name
    order by count(distinct p.id) desc,c.name,c.id
    limit 8
  `.execute(tx)
  ).rows;
  return { keywords: rows.map((row) => row.name) };
}

export async function searchSuggestions(
  tx: TransactionContext,
  input: string,
  limitPerKind = 4,
): Promise<{
  normalizedQuery: string;
  keywords: string[];
  products: Array<{ id: string; label: string; path: string }>;
  categories: Array<{ id: string; label: string; path: string }>;
  brands: Array<{ id: string; label: string; path: string }>;
}> {
  if (
    [...input].length > 200 ||
    !Number.isInteger(limitPerKind) ||
    limitPerKind < 1 ||
    limitPerKind > 5
  )
    throw new DomainError('ValidationError');

  const normalized = normalizePersian(input);
  // Fold on reads to remain compatible with the active fa-search-v1 generation.
  const matched = foldPersianForSearch(normalized.primary);
  const matchedAlternate = foldPersianForSearch(normalized.alternate);
  const foldedTitle = foldedSearchText(sql.ref('sd.title_normalized'));
  const foldedTerms = foldedSearchText(sql.ref('sd.terms_alternate'));
  const foldedVector = sql`to_tsvector('simple',${foldedTerms})`;
  if (!normalized.primary)
    return { normalizedQuery: '', keywords: [], products: [], categories: [], brands: [] };

  const control = (
    await sql<{ active_generation_id: string; normalization_version: string; state: string }>`
      select sc.active_generation_id,sg.normalization_version,sg.state
      from search_control sc
      join search_generation sg on sg.id=sc.active_generation_id
      where sc.scope_code='public'
    `.execute(tx)
  ).rows[0];
  if (
    !control ||
    control.state !== 'active' ||
    control.normalization_version !== SEARCH_NORMALIZATION_VERSION
  )
    throw new DomainError('ServiceUnavailable');

  const prefix = prefixPattern(matched);
  const tokenPrefix = productTokenPrefixQuery(normalized.alternate);
  const tokenPrefixPredicate = tokenPrefix
    ? sql`${foldedVector} @@ to_tsquery('simple',${tokenPrefix})`
    : sql`false`;
  const typo = typoToleranceProfile(matched);
  const productTypoWordScore = sql`greatest(
    word_similarity(${matched},${foldedTitle}),
    word_similarity(${matchedAlternate},${foldedTerms})
  )`;
  const productTypoWholeScore = sql`greatest(
    similarity(${foldedTitle},${matched}),
    similarity(${foldedTerms},${matchedAlternate})
  )`;
  const productTypoPredicate = typo.enabled
    ? sql`${productTypoWordScore}>=${typo.wordSimilarity} and ${productTypoWholeScore}>=${typo.wholeSimilarity}`
    : sql`false`;
  const productRows = (
    await sql<{ id: string; label: string; path: string }>`
      select p.id,p.title label,r.original_path path
      from search_document sd
      join product p on p.id=sd.resource_id
      join route_claim r on r.id=sd.route_id
        and r.status='active' and r.kind='product'
      where sd.generation_id=${control.active_generation_id}
        and sd.resource_kind='product'
        and sd.visible
        and p.active
        and (
          ${foldedTitle}=${matched}
          or ${foldedTitle} like ${prefix} escape '!'
          or ${foldedVector} @@ plainto_tsquery('simple',${matchedAlternate})
          or ${tokenPrefixPredicate}
          or (${productTypoPredicate})
        )
      order by
        case
          when ${foldedTitle}=${matched} then 0
          when ${foldedTitle} like ${prefix} escape '!' then 1
          when ${foldedVector} @@ plainto_tsquery('simple',${matchedAlternate}) then 2
          when ${tokenPrefixPredicate} then 3
          else 4
        end,
        greatest(
          ts_rank_cd(${foldedVector},plainto_tsquery('simple',${matchedAlternate}))::double precision,
          ${productTypoWordScore}::double precision,
          ${productTypoWholeScore}::double precision
        ) desc,
        p.id
      limit ${limitPerKind}
    `.execute(tx)
  ).rows;

  const plainPrefix = matched.replace(/[\\%_]/g, (value) => '\\' + value) + '%';
  const entityMatch = (column: ReturnType<typeof sql.ref>) => {
    const foldedColumn = sql`lower(${foldedSearchText(column)})`;
    const wordScore = sql`word_similarity(${matched},${foldedColumn})`;
    const wholeScore = sql`similarity(${foldedColumn},${matched})`;
    const typoMatch = typo.enabled
      ? sql`${wordScore}>=${typo.wordSimilarity} and ${wholeScore}>=${typo.wholeSimilarity}`
      : sql`false`;
    return sql`(
      ${foldedColumn} like ${plainPrefix} escape '\\'
      or (${typoMatch})
    )`;
  };
  const categories = (
    await sql<{ id: string; label: string; path: string }>`
      select c.id,c.name label,r.original_path path
      from category c
      join route_claim r on r.category_id=c.id
        and r.status='active' and r.kind='category'
      where c.status='active' and ${entityMatch(sql.ref('c.name'))}
      order by
        case when lower(${foldedSearchText(sql.ref('c.name'))}) like ${plainPrefix} escape '\\' then 0 else 1 end,
        similarity(lower(${foldedSearchText(sql.ref('c.name'))}),${matched}) desc,
        c.position,
        c.id
      limit ${limitPerKind}
    `.execute(tx)
  ).rows;
  const brands = (
    await sql<{ id: string; label: string; path: string }>`
      select b.id,b.name label,r.original_path path
      from brand b
      join route_claim r on r.brand_id=b.id
        and r.status='active' and r.kind='brand'
      where b.status='active' and ${entityMatch(sql.ref('b.name'))}
      order by
        case when lower(${foldedSearchText(sql.ref('b.name'))}) like ${plainPrefix} escape '\\' then 0 else 1 end,
        similarity(lower(${foldedSearchText(sql.ref('b.name'))}),${matched}) desc,
        b.name,
        b.id
      limit ${limitPerKind}
    `.execute(tx)
  ).rows;

  const keywords = [
    ...new Set([
      ...categories.map((item) => item.label),
      ...productRows.map((item) => item.label.split(/\s+/u).slice(0, 3).join(' ')),
    ]),
  ]
    .filter((item) => [...item].length >= 2)
    .slice(0, 6);
  return {
    normalizedQuery: normalized.primary,
    keywords,
    products: productRows,
    categories,
    brands,
  };
}

export async function recordSearchEvent(
  tx: TransactionContext,
  input: {
    eventId: string;
    normalizedQuery: string;
    queryState: 'results' | 'no_results';
    resultCount: number;
    filters: Record<string, string | boolean>;
  },
): Promise<void> {
  const normalized = normalizePersian(input.normalizedQuery).primary;
  if (!normalized || normalized.length > 200 || input.resultCount < 0)
    throw new DomainError('ValidationError');
  await sql`insert into search_query_event(
    id,normalized_query,query_state,result_count,filters
  ) values(
    ${input.eventId},${'[redacted]'},${input.queryState},${input.resultCount},
    ${JSON.stringify({})}::jsonb
  ) on conflict(id) do nothing`.execute(tx);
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
