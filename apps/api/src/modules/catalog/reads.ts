import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';
import type { Schemas } from '../../foundation/records.js';
import { DomainError } from '../../foundation/domain-error.js';
import { storefrontEffectiveProductPriceExpr } from '../promotion/effective-price.js';
export async function products(
  tx: TransactionContext,
  ids: string[],
): Promise<Schemas['ProductAdmin'][]> {
  if (!ids.length) return [];
  return (
    await sql<{
      value: Schemas['ProductAdmin'];
    }>`select jsonb_build_object('id',p.id,'version',p.version::text,'title',title,'shortDescription',short_description,
    'body',body_document,'quickView',quick_view,'brandId',brand_id,'categoryIds',coalesce((select jsonb_agg(category_id order by category_id) from product_category where product_id=p.id),'[]'::jsonb),
    'primaryCategoryId',primary_category_id,'attributes','[]'::jsonb,'variantAxisIds','[]'::jsonb,
    'saleChannelMode',sale_channel_mode,'effectiveSaleChannel',sale.effective_channel,
    'saleChannelSource',sale.source,'saleChannelSourceCategoryId',sale.source_category_id,
    'shippingWeightMissing',coalesce((select bool_or(s.weight_g is null or s.weight_g<=0)
      from sku s where s.product_id=p.id and s.status<>'archived'),true),
    'active',active,'createdAt',created_at,'updatedAt',updated_at) as value
    from product p cross join lateral resolve_product_sale_channel(p.id) sale
    where p.id in (${sql.join(ids)})`.execute(tx)
  ).rows.map((r) => r.value);
}
export async function skus(
  tx: TransactionContext,
  productIds: string[],
  lock = false,
): Promise<Schemas['SkuAdmin'][]> {
  if (!productIds.length) return [];
  return (
    await sql<{
      value: Schemas['SkuAdmin'];
    }>`select jsonb_build_object('id',id,'version',version::text,'productId',product_id,'code',code,'barcode',barcode,'options','[]'::jsonb,'attributes','[]'::jsonb,
    'weightG',weight_g::text,'lengthMm',length_mm::text,'widthMm',width_mm::text,'heightMm',height_mm::text,'status',status) as value from sku where product_id in (${sql.join(productIds)}) order by id ${lock ? sql`for share` : sql``}`.execute(
      tx,
    )
  ).rows.map((r) => r.value);
}
export type RelatedProductBasis = 'category' | 'brand' | 'category_and_brand' | 'none';

export async function relatedProductIds(
  tx: TransactionContext,
  productId: string,
  primaryCategoryId: string | null,
  brandId: string | null,
  limit = 8,
): Promise<{ ids: string[]; basis: RelatedProductBasis }> {
  const boundedLimit = Math.min(Math.max(Math.trunc(limit), 1), 12);
  const categoryIds = primaryCategoryId
    ? (
        await sql<{ id: string }>`
          select p.id
          from product p
          join route_claim route
            on route.product_id=p.id and route.kind='product' and route.status='active'
          where p.active
            and p.id<>${productId}
            and exists (
              select 1
              from product_category pc
              where pc.product_id=p.id and pc.category_id=${primaryCategoryId}
            )
          order by p.updated_at desc,p.id desc
          limit ${boundedLimit}
        `.execute(tx)
      ).rows.map((row) => row.id)
    : [];

  const remaining = boundedLimit - categoryIds.length;
  const excluded = [productId, ...categoryIds];
  const brandIds =
    remaining > 0 && brandId
      ? (
          await sql<{ id: string }>`
            select p.id
            from product p
            join route_claim route
              on route.product_id=p.id and route.kind='product' and route.status='active'
            where p.active
              and p.brand_id=${brandId}
              and p.id not in (${sql.join(excluded)})
            order by p.updated_at desc,p.id desc
            limit ${remaining}
          `.execute(tx)
        ).rows.map((row) => row.id)
      : [];

  return {
    ids: [...categoryIds, ...brandIds],
    basis:
      categoryIds.length > 0 && brandIds.length > 0
        ? 'category_and_brand'
        : categoryIds.length > 0
          ? 'category'
          : brandIds.length > 0
            ? 'brand'
            : 'none',
  };
}

export type StorefrontDiscoverySort = 'priceAsc' | 'priceDesc' | 'newest' | 'bestSelling';

function currentPriceExpr() {
  return storefrontEffectiveProductPriceExpr();
}

function inStockPredicate() {
  return sql`exists(
    select 1 from sku s
    join inventory_account ia on ia.sku_id=s.id
    join stock_location sl on sl.id=ia.stock_location_id and sl.status='active'
    where s.product_id=p.id and s.status='enabled' and ia.on_hand-ia.reserved>0
  )`;
}

function activeProductRoutePredicate() {
  return sql`exists(
    select 1 from route_claim route
    where route.product_id=p.id and route.kind='product' and route.status='active'
  )`;
}

function validateDiscoveryPriceRange(minPriceIrr?: string, maxPriceIrr?: string): void {
  for (const value of [minPriceIrr, maxPriceIrr])
    if (value !== undefined && !/^[0-9]{1,38}$/.test(value))
      throw new DomainError('ValidationError');
  if (
    minPriceIrr !== undefined &&
    maxPriceIrr !== undefined &&
    BigInt(minPriceIrr) > BigInt(maxPriceIrr)
  )
    throw new DomainError('ValidationError');
}

function pricePredicate(price: ReturnType<typeof currentPriceExpr>, min?: string, max?: string) {
  return min !== undefined && max !== undefined
    ? sql`${price} between ${min} and ${max}`
    : min !== undefined
      ? sql`${price}>=${min}`
      : max !== undefined
        ? sql`${price}<=${max}`
        : sql`true`;
}

type DiscoveryFilterSummary = {
  minPriceIrr: string | null;
  maxPriceIrr: string | null;
  inStockCount: number;
};

export async function brandProductIds(
  tx: TransactionContext,
  brandId: string,
  page: number,
  pageSize: number,
  sort?: StorefrontDiscoverySort,
  minPriceIrr?: string,
  maxPriceIrr?: string,
  inStockOnly = false,
): Promise<{ total: number; ids: string[]; filters: DiscoveryFilterSummary }> {
  validateDiscoveryPriceRange(minPriceIrr, maxPriceIrr);
  const price = currentPriceExpr();
  const baseWhere = sql`p.active and ${activeProductRoutePredicate()} and p.brand_id=${brandId}`;
  const selectedPrice = pricePredicate(price, minPriceIrr, maxPriceIrr);
  const selectedStock = inStockOnly ? inStockPredicate() : sql`true`;
  const where = sql`${baseWhere} and ${selectedPrice} and ${selectedStock}`;

  const total = (
    await sql<{ total: number }>`select count(*)::int total from product p where ${where}`.execute(
      tx,
    )
  ).rows[0]!.total;
  if (page > Math.max(1, Math.ceil(total / pageSize))) throw new DomainError('ResourceNotFound');

  const range = (
    await sql<{ min_price: string | null; max_price: string | null }>`
      select min(${price})::text min_price,max(${price})::text max_price
      from product p
      where ${baseWhere} and ${selectedStock}
    `.execute(tx)
  ).rows[0]!;
  const inStockCount = (
    await sql<{ count: number }>`
      select count(*)::int count
      from product p
      where ${baseWhere} and ${selectedPrice} and ${inStockPredicate()}
    `.execute(tx)
  ).rows[0]!.count;

  const priceJoin =
    sort === 'priceAsc' || sort === 'priceDesc'
      ? sql`left join lateral (select ${price} sort_price) current_price on true`
      : sql``;
  const salesJoin =
    sort === 'bestSelling'
      ? sql`left join lateral (
          select coalesce(sum(ol.quantity),0)::bigint sold_units
          from commerce_order_line ol
          join commerce_order o on o.id=ol.order_id
          where ol.product_id=p.id and o.payment_status='paid'
            and o.status<>'cancelled' and o.created_at>=now()-interval '30 days'
        ) recent_sales on true`
      : sql``;
  const order =
    sort === 'priceAsc'
      ? sql`current_price.sort_price asc nulls last,p.id asc`
      : sort === 'priceDesc'
        ? sql`current_price.sort_price desc nulls last,p.id asc`
        : sort === 'newest'
          ? sql`p.created_at desc,p.id desc`
          : sort === 'bestSelling'
            ? sql`recent_sales.sold_units desc,p.updated_at desc,p.id desc`
            : sql`p.updated_at desc,p.id desc`;
  const ids = (
    await sql<{ id: string }>`
      select p.id
      from product p
      ${priceJoin}
      ${salesJoin}
      where ${where}
      order by ${order}
      limit ${pageSize} offset ${(page - 1) * pageSize}
    `.execute(tx)
  ).rows.map((row) => row.id);

  return {
    total,
    ids,
    filters: {
      minPriceIrr: range.min_price,
      maxPriceIrr: range.max_price,
      inStockCount,
    },
  };
}

export async function categoryProductIds(
  tx: TransactionContext,
  rankingCategoryId: string,
  categoryIds: string[],
  page: number,
  pageSize: number,
  sort?: StorefrontDiscoverySort,
  brandId?: string,
  minPriceIrr?: string,
  maxPriceIrr?: string,
  inStockOnly = false,
): Promise<{
  total: number;
  ids: string[];
  brandCounts: Array<{ brandId: string; count: number }>;
  rankingVersion: string | null;
  filters: DiscoveryFilterSummary;
}> {
  validateDiscoveryPriceRange(minPriceIrr, maxPriceIrr);
  if (!categoryIds.length)
    return {
      total: 0,
      ids: [],
      brandCounts: [],
      rankingVersion: null,
      filters: { minPriceIrr: null, maxPriceIrr: null, inStockCount: 0 },
    };

  const price = currentPriceExpr();
  const baseWhere = sql`p.active and ${activeProductRoutePredicate()} and exists(
    select 1 from product_category pc
    where pc.product_id=p.id and pc.category_id in (${sql.join(categoryIds)})
  )`;
  const selectedBrand = brandId ? sql`p.brand_id=${brandId}` : sql`true`;
  const selectedPrice = pricePredicate(price, minPriceIrr, maxPriceIrr);
  const selectedStock = inStockOnly ? inStockPredicate() : sql`true`;
  const where = sql`${baseWhere} and ${selectedBrand} and ${selectedPrice} and ${selectedStock}`;

  const total = (
    await sql<{ total: number }>`select count(*)::int total from product p where ${where}`.execute(
      tx,
    )
  ).rows[0]!.total;
  if (page > Math.max(1, Math.ceil(total / pageSize))) throw new DomainError('ResourceNotFound');

  const brandRows = (
    await sql<{ brand_id: string; count: number }>`
      select p.brand_id,count(*)::int count
      from product p
      join brand b on b.id=p.brand_id and b.status='active'
      where ${baseWhere} and ${selectedPrice} and ${selectedStock} and p.brand_id is not null
      group by p.brand_id
      order by (p.brand_id=${brandId ?? null}) desc nulls last,p.brand_id
      limit 101
    `.execute(tx)
  ).rows;
  // The facet contract supports a truncated list. Keep its selected brand in the
  // bounded window; a large catalog must not make the entire category fail.

  const range = (
    await sql<{ min_price: string | null; max_price: string | null }>`
      select min(${price})::text min_price,max(${price})::text max_price
      from product p
      where ${baseWhere} and ${selectedBrand} and ${selectedStock}
    `.execute(tx)
  ).rows[0]!;
  const inStockCount = (
    await sql<{ count: number }>`
      select count(*)::int count
      from product p
      where ${baseWhere} and ${selectedBrand} and ${selectedPrice} and ${inStockPredicate()}
    `.execute(tx)
  ).rows[0]!.count;

  const ranking =
    sort === undefined
      ? (
          await sql<{ id: string; version: string }>`
            select id,version::text
            from category_ranking_revision
            where category_id=${rankingCategoryId} and state='active'
            limit 1
          `.execute(tx)
        ).rows[0]
      : undefined;
  const rankingJoin = ranking
    ? sql`left join category_ranking_score category_rank
        on category_rank.revision_id=${ranking.id} and category_rank.product_id=p.id`
    : sql``;
  const merchandising =
    sort === undefined
      ? (
          await sql<{ id: string; version: string }>`
            select id,version::text
            from merchandising_rule_revision
            where scope_type='category' and scope_id=${rankingCategoryId} and state='active'
            limit 1
          `.execute(tx)
        ).rows[0]
      : undefined;
  const merchandisingJoin = merchandising
    ? sql`left join merchandising_rule_entry merchandising_rule
        on merchandising_rule.revision_id=${merchandising.id}
        and merchandising_rule.product_id=p.id`
    : sql``;
  const priceJoin =
    sort === 'priceAsc' || sort === 'priceDesc'
      ? sql`left join lateral (select ${price} sort_price) current_price on true`
      : sql``;
  const salesJoin =
    sort === 'bestSelling'
      ? sql`left join lateral (
          select coalesce(sum(ol.quantity),0)::bigint sold_units
          from commerce_order_line ol
          join commerce_order o on o.id=ol.order_id
          where ol.product_id=p.id and o.payment_status='paid'
            and o.status<>'cancelled' and o.created_at>=now()-interval '30 days'
        ) recent_sales on true`
      : sql``;
  const order =
    sort === 'priceAsc'
      ? sql`current_price.sort_price asc nulls last,p.id asc`
      : sort === 'priceDesc'
        ? sql`current_price.sort_price desc nulls last,p.id asc`
        : sort === 'newest'
          ? sql`p.created_at desc,p.id desc`
          : sort === 'bestSelling'
            ? sql`recent_sales.sold_units desc,p.updated_at desc,p.id desc`
            : merchandising
              ? sql`
                  case when merchandising_rule.action='pin' then 0
                    when merchandising_rule.action='boost' then 1 else 2 end asc,
                  case when merchandising_rule.action='pin' then merchandising_rule.position end asc nulls last,
                  case when merchandising_rule.action='boost' then merchandising_rule.priority end desc nulls last,
                  ${ranking ? sql`category_rank.rank asc nulls last,` : sql``}
                  p.updated_at desc,p.id desc
                `
              : ranking
                ? sql`category_rank.rank asc nulls last,p.updated_at desc,p.id desc`
                : sql`p.updated_at desc,p.id desc`;
  const ids = (
    await sql<{ id: string }>`
      select p.id
      from product p
      ${rankingJoin}
      ${merchandisingJoin}
      ${priceJoin}
      ${salesJoin}
      where ${where}
      order by ${order}
      limit ${pageSize} offset ${(page - 1) * pageSize}
    `.execute(tx)
  ).rows.map((row) => row.id);

  return {
    total,
    ids,
    brandCounts: brandRows.map((row) => ({ brandId: row.brand_id, count: row.count })),
    rankingVersion: ranking?.version ?? null,
    filters: {
      minPriceIrr: range.min_price,
      maxPriceIrr: range.max_price,
      inStockCount,
    },
  };
}
export async function affectedProducts(
  tx: TransactionContext,
  brandId: string | null,
  categoryIds: string[],
): Promise<string[]> {
  const rows = (
    await sql<{
      id: string;
    }>`select p.id from product p where active and ${brandId ? sql`brand_id=${brandId}` : categoryIds.length ? sql`exists(select 1 from product_category pc where pc.product_id=p.id and pc.category_id in (${sql.join(categoryIds)}))` : sql`false`} order by id limit 101`.execute(
      tx,
    )
  ).rows;
  if (rows.length > 100)
    throw new DomainError('Conflict', { reasonCode: 'ProjectionChangeTooLarge' });
  return rows.map((r) => r.id);
}
import type { CursorPosition } from '../../foundation/cursor.js';
export async function adminProductIds(
  tx: TransactionContext,
  search: string,
  limit: number,
  position: CursorPosition | null,
  effectiveSaleChannel?: 'online_and_in_store' | 'in_store_only',
  saleChannelSource?: 'product' | 'primary_category' | 'ancestor_category' | 'global',
) {
  return (
    await sql<{
      id: string;
      sort: string;
    }>`select p.id,p.title sort
       from product p
       cross join lateral resolve_product_sale_channel(p.id) sale
       where p.title ilike ${'%' + search + '%'}
       ${effectiveSaleChannel ? sql`and sale.effective_channel=${effectiveSaleChannel}` : sql``}
       ${saleChannelSource ? sql`and sale.source=${saleChannelSource}` : sql``}
       ${position ? sql`and (p.title,p.id)>(${position.sort},${position.id}::uuid)` : sql``}
       order by p.title,p.id limit ${limit + 1}`.execute(tx)
  ).rows;
}

export type PurchaseSkuFact = {
  productActive: boolean;
  skuId: string;
  productId: string;
  title: string;
  skuCode: string;
  skuStatus: 'enabled' | 'disabled' | 'archived';
  effectiveSaleChannel: 'online_and_in_store' | 'in_store_only';
};

export async function purchaseSkuFacts(
  tx: TransactionContext,
  skuIds: string[],
): Promise<Map<string, PurchaseSkuFact>> {
  if (!skuIds.length) return new Map();
  const rows = (
    await sql<{
      sku_id: string;
      product_id: string;
      title: string;
      sku_code: string;
      sku_status: PurchaseSkuFact['skuStatus'];
      product_active: boolean;
      effective_sale_channel: PurchaseSkuFact['effectiveSaleChannel'];
    }>`select s.id sku_id,s.product_id,p.title,s.code sku_code,s.status sku_status,
       p.active product_active,sale.effective_channel effective_sale_channel
       from sku s join product p on p.id=s.product_id
       cross join lateral resolve_product_sale_channel(p.id) sale
       where s.id in (${sql.join(skuIds)})`.execute(tx)
  ).rows;
  return new Map(
    rows.map((row) => [
      row.sku_id,
      {
        skuId: row.sku_id,
        productId: row.product_id,
        title: row.title,
        skuCode: row.sku_code,
        skuStatus: row.sku_status,
        productActive: row.product_active,
        effectiveSaleChannel: row.effective_sale_channel,
      },
    ]),
  );
}
