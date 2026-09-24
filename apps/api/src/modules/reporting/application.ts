import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';

function count(value: string | number | bigint | null | undefined): number {
  const n = Number(value ?? 0);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Unsafe reporting count');
  return n;
}

export async function analytics(tx: TransactionContext) {
  const row = (
    await sql<{
      products_total: string;
      products_published: string;
      products_draft: string;
      products_unpublished: string;
      skus_enabled: string;
      skus_with_current_price: string;
      skus_in_stock: string;
      skus_out_of_stock: string;
      inventory_accounts: string;
      available_units: string;
    }>`
      with current_price as (
        select distinct pt.sku_id
        from price_timeline pt
        join price_revision pr on pr.id=pt.selected_revision_id
        join price_period pp on pp.revision_id=pr.id
        where pp.valid_from<=now() and (pp.valid_to is null or pp.valid_to>now())
      ),
      stock as (
        select sku_id, sum(on_hand-reserved)::bigint as available
        from inventory_account
        group by sku_id
      )
      select
        (select count(*) from product where status<>'archived')::text as products_total,
        (select count(*) from product where status='published')::text as products_published,
        (select count(*) from product where status='draft')::text as products_draft,
        (select count(*) from product where status='unpublished')::text as products_unpublished,
        (select count(*) from sku where status='enabled')::text as skus_enabled,
        (select count(*) from sku s where s.status='enabled' and exists(select 1 from current_price cp where cp.sku_id=s.id))::text as skus_with_current_price,
        (select count(*) from sku s where s.status='enabled' and coalesce((select available from stock st where st.sku_id=s.id),0)>0)::text as skus_in_stock,
        (select count(*) from sku s where s.status='enabled' and coalesce((select available from stock st where st.sku_id=s.id),0)=0)::text as skus_out_of_stock,
        (select count(*) from inventory_account)::text as inventory_accounts,
        coalesce((select sum(on_hand-reserved) from inventory_account),0)::text as available_units
    `.execute(tx)
  ).rows[0];
  if (!row) throw new Error('Reporting row missing');
  return {
    productsTotal: count(row.products_total),
    productsPublished: count(row.products_published),
    productsDraft: count(row.products_draft),
    productsUnpublished: count(row.products_unpublished),
    skusEnabled: count(row.skus_enabled),
    skusWithCurrentPrice: count(row.skus_with_current_price),
    skusInStock: count(row.skus_in_stock),
    skusOutOfStock: count(row.skus_out_of_stock),
    inventoryAccounts: count(row.inventory_accounts),
    availableUnits: count(row.available_units),
  };
}

export async function marketing(tx: TransactionContext) {
  const row = (
    await sql<{
      active_brands: string;
      active_categories: string;
      published_products: string;
      approved_products: string;
      products_with_primary_media: string;
      active_product_routes: string;
      indexable_product_routes: string;
      seo_missing_title: string;
      seo_missing_description: string;
      discoverable_products: string;
    }>`
      select
        (select count(*) from brand where status='active')::text as active_brands,
        (select count(*) from category where status='active')::text as active_categories,
        (select count(*) from product where status='published')::text as published_products,
        (select count(*) from product where sale_eligibility_status='approved' and status<>'archived')::text as approved_products,
        (select count(distinct product_id) from product_media where is_primary=true)::text as products_with_primary_media,
        (select count(*) from route_claim where kind='product' and status='active')::text as active_product_routes,
        (select count(*) from route_claim r join seo_metadata m on m.route_id=r.id where r.kind='product' and r.status='active' and m.indexable=true)::text as indexable_product_routes,
        (select count(*) from route_claim r join seo_metadata m on m.route_id=r.id where r.kind='product' and r.status='active' and (m.title is null or btrim(m.title)=''))::text as seo_missing_title,
        (select count(*) from route_claim r join seo_metadata m on m.route_id=r.id where r.kind='product' and r.status='active' and (m.description is null or btrim(m.description)=''))::text as seo_missing_description,
        (
          select count(*)
          from product p
          where p.status='published'
            and exists(select 1 from product_media pm where pm.product_id=p.id and pm.is_primary=true)
            and exists(
              select 1 from route_claim r
              join seo_metadata m on m.route_id=r.id
              where r.product_id=p.id and r.kind='product' and r.status='active' and m.indexable=true
            )
        )::text as discoverable_products
    `.execute(tx)
  ).rows[0];
  if (!row) throw new Error('Reporting row missing');
  return {
    activeBrands: count(row.active_brands),
    activeCategories: count(row.active_categories),
    publishedProducts: count(row.published_products),
    approvedProducts: count(row.approved_products),
    productsWithPrimaryMedia: count(row.products_with_primary_media),
    activeProductRoutes: count(row.active_product_routes),
    indexableProductRoutes: count(row.indexable_product_routes),
    seoMissingTitle: count(row.seo_missing_title),
    seoMissingDescription: count(row.seo_missing_description),
    discoverableProducts: count(row.discoverable_products),
  };
}
