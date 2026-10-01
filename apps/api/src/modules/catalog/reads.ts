import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';
import type { Schemas } from '../../foundation/records.js';
import { DomainError } from '../../foundation/domain-error.js';
export async function products(
  tx: TransactionContext,
  ids: string[],
): Promise<Schemas['ProductAdmin'][]> {
  if (!ids.length) return [];
  return (
    await sql<{
      value: Schemas['ProductAdmin'];
    }>`select jsonb_build_object('id',p.id,'version',p.version::text,'title',title,'shortDescription',short_description,
    'body',body_document,'brandId',brand_id,'categoryIds',coalesce((select jsonb_agg(category_id order by category_id) from product_category where product_id=p.id),'[]'::jsonb),
    'primaryCategoryId',primary_category_id,'attributes','[]'::jsonb,'variantAxisIds','[]'::jsonb,'status',status,'saleEligibilityStatus',sale_eligibility_status,'createdAt',created_at,'updatedAt',updated_at) as value
    from product p where id in (${sql.join(ids)})`.execute(tx)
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
export async function brandProductIds(
  tx: TransactionContext,
  brandId: string,
  page: number,
  pageSize: number,
  sort?: 'priceAsc' | 'priceDesc',
): Promise<{ total: number; ids: string[] }> {
  const where = sql`p.status='published' and p.brand_id=${brandId}`;
  const total = (
    await sql<{ total: number }>`select count(*)::int total from product p where ${where}`.execute(
      tx,
    )
  ).rows[0]!.total;
  if (page > Math.max(1, Math.ceil(total / pageSize))) throw new DomainError('ResourceNotFound');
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
      ? sql`current_price.sort_price asc nulls last,p.id asc`
      : sort === 'priceDesc'
        ? sql`current_price.sort_price desc nulls last,p.id asc`
        : sql`p.updated_at desc,p.id desc`;
  const ids = (
    await sql<{
      id: string;
    }>`select p.id from product p ${priceJoin} where ${where} order by ${order} limit ${pageSize} offset ${(page - 1) * pageSize}`.execute(
      tx,
    )
  ).rows.map((r) => r.id);
  return { total, ids };
}

export async function categoryProductIds(
  tx: TransactionContext,
  categoryIds: string[],
  page: number,
  pageSize: number,
  sort?: 'priceAsc' | 'priceDesc',
  brandId?: string,
): Promise<{
  total: number;
  ids: string[];
  brandCounts: Array<{ brandId: string; count: number }>;
}> {
  if (!categoryIds.length) return { total: 0, ids: [], brandCounts: [] };
  const baseWhere = sql`p.status='published' and exists(select 1 from product_category pc where pc.product_id=p.id and pc.category_id in (${sql.join(categoryIds)}))`;
  const where = brandId ? sql`${baseWhere} and p.brand_id=${brandId}` : baseWhere;
  const total = (
    await sql<{ total: number }>`select count(*)::int total from product p where ${where}`.execute(
      tx,
    )
  ).rows[0]!.total;
  if (page > Math.max(1, Math.ceil(total / pageSize))) throw new DomainError('ResourceNotFound');
  const brandRows = (
    await sql<{ brand_id: string; count: number }>`select p.brand_id,count(*)::int count
      from product p join brand b on b.id=p.brand_id and b.status='active'
      where ${baseWhere} and p.brand_id is not null
      group by p.brand_id order by p.brand_id limit 101`.execute(tx)
  ).rows;
  if (brandRows.length > 100) throw new DomainError('ServiceUnavailable');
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
      ? sql`current_price.sort_price asc nulls last,p.id asc`
      : sort === 'priceDesc'
        ? sql`current_price.sort_price desc nulls last,p.id asc`
        : sql`p.updated_at desc,p.id desc`;
  const ids = (
    await sql<{
      id: string;
    }>`select p.id from product p ${priceJoin} where ${where} order by ${order} limit ${pageSize} offset ${(page - 1) * pageSize}`.execute(
      tx,
    )
  ).rows.map((r) => r.id);
  return {
    total,
    ids,
    brandCounts: brandRows.map((row) => ({ brandId: row.brand_id, count: row.count })),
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
    }>`select p.id from product p where status='published' and ${brandId ? sql`brand_id=${brandId}` : categoryIds.length ? sql`exists(select 1 from product_category pc where pc.product_id=p.id and pc.category_id in (${sql.join(categoryIds)}))` : sql`false`} order by id limit 101`.execute(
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
) {
  return (
    await sql<{
      id: string;
      sort: string;
    }>`select id,title sort from product where title ilike ${'%' + search + '%'} ${position ? sql`and (title,id)>(${position.sort},${position.id}::uuid)` : sql``} order by title,id limit ${limit + 1}`.execute(
      tx,
    )
  ).rows;
}

export type PurchaseSkuFact = {
  saleEligibilityStatus: string;
  skuId: string;
  productId: string;
  title: string;
  skuCode: string;
  skuStatus: 'enabled' | 'disabled' | 'archived';
  productStatus: 'draft' | 'published' | 'unpublished' | 'archived';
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
      product_status: PurchaseSkuFact['productStatus'];
      sale_eligibility_status: string;
    }>`select s.id sku_id,s.product_id,p.title,s.code sku_code,s.status sku_status,
       p.status product_status,p.sale_eligibility_status from sku s join product p on p.id=s.product_id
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
        productStatus: row.product_status,
        saleEligibilityStatus: row.sale_eligibility_status,
      },
    ]),
  );
}
