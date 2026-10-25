import { sql } from 'kysely';
import type { Schemas } from '../../foundation/records.js';
import type { TransactionContext } from '../../foundation/transaction.js';
import { acquisitionSources } from './acquisition.js';

function count(value: string | number | bigint | null | undefined): number {
  const n = Number(value ?? 0);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Unsafe reporting count');
  return n;
}

function percentage(numerator: number, denominator: number): number {
  if (!denominator) return 0;
  return Math.round((numerator / denominator) * 10000) / 100;
}

export async function analytics(tx: TransactionContext): Promise<Schemas['AnalyticsDashboard']> {
  const row = (
    await sql<{
      products_total: string;
      active_products: string;
      inactive_products: string;
      skus_enabled: string;
      skus_with_current_price: string;
      skus_in_stock: string;
      skus_out_of_stock: string;
      inventory_accounts: string;
      available_units: string;
      orders_today: string;
      orders_7d: string;
      orders_30d: string;
      revenue_today_irr: string;
      revenue_7d_irr: string;
      revenue_30d_irr: string;
      aov_30d_irr: string;
      sessions_7d: string;
      product_views_7d: string;
      add_to_carts_7d: string;
      checkout_starts_7d: string;
      purchases_7d: string;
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
        (select count(*) from product)::text as products_total,
        (select count(*) from product where active)::text as active_products,
        (select count(*) from product where not active)::text as inactive_products,
        (select count(*) from sku where status='enabled')::text as skus_enabled,
        (select count(*) from sku s where s.status='enabled'
          and exists(select 1 from current_price cp where cp.sku_id=s.id))::text
          as skus_with_current_price,
        (select count(*) from sku s where s.status='enabled'
          and coalesce((select available from stock st where st.sku_id=s.id),0)>0)::text
          as skus_in_stock,
        (select count(*) from sku s where s.status='enabled'
          and coalesce((select available from stock st where st.sku_id=s.id),0)=0)::text
          as skus_out_of_stock,
        (select count(*) from inventory_account)::text as inventory_accounts,
        coalesce((select sum(on_hand-reserved) from inventory_account),0)::text as available_units,
        (select count(*) from commerce_order
          where status<>'cancelled' and created_at>=date_trunc('day',now()))::text as orders_today,
        (select count(*) from commerce_order
          where status<>'cancelled' and created_at>=now()-interval '7 days')::text as orders_7d,
        (select count(*) from commerce_order
          where status<>'cancelled' and created_at>=now()-interval '30 days')::text as orders_30d,
        coalesce((select sum(total_irr) from commerce_order
          where payment_status='paid' and created_at>=date_trunc('day',now())),0)::text
          as revenue_today_irr,
        coalesce((select sum(total_irr) from commerce_order
          where payment_status='paid' and created_at>=now()-interval '7 days'),0)::text
          as revenue_7d_irr,
        coalesce((select sum(total_irr) from commerce_order
          where payment_status='paid' and created_at>=now()-interval '30 days'),0)::text
          as revenue_30d_irr,
        coalesce((select round(sum(total_irr)/nullif(count(*),0))
          from commerce_order where payment_status='paid'
          and created_at>=now()-interval '30 days'),0)::text as aov_30d_irr,
        (select count(distinct session_id) from storefront_analytics_event
          where occurred_at>=now()-interval '7 days')::text as sessions_7d,
        (select count(*) from storefront_analytics_event where event_type='product_view'
          and occurred_at>=now()-interval '7 days')::text as product_views_7d,
        (select count(*) from storefront_analytics_event where event_type='add_to_cart'
          and occurred_at>=now()-interval '7 days')::text as add_to_carts_7d,
        (select count(*) from storefront_analytics_event where event_type='checkout_start'
          and occurred_at>=now()-interval '7 days')::text as checkout_starts_7d,
        (select count(*) from commerce_order
          where payment_status='paid' and created_at>=now()-interval '7 days')::text as purchases_7d
    `.execute(tx)
  ).rows[0];
  if (!row) throw new Error('Reporting row missing');

  const topRows = (
    await sql<{
      product_id: string;
      title: string;
      views: string;
      add_to_carts: string;
      units_sold: string;
      revenue_irr: string;
    }>`
      with events as (
        select resource_id product_id,
          count(*) filter(where event_type='product_view')::bigint views,
          count(*) filter(where event_type='add_to_cart')::bigint add_to_carts
        from storefront_analytics_event
        where resource_id is not null and occurred_at>=now()-interval '30 days'
        group by resource_id
      ),
      sales as (
        select l.product_id,
          sum(l.quantity)::bigint units_sold,
          sum(l.line_total_irr)::numeric revenue_irr
        from commerce_order_line l
        join commerce_order o on o.id=l.order_id
        where l.product_id is not null and o.payment_status='paid'
          and o.created_at>=now()-interval '30 days'
        group by l.product_id
      ),
      combined as (
        select coalesce(e.product_id,s.product_id) product_id,
          coalesce(e.views,0) views,
          coalesce(e.add_to_carts,0) add_to_carts,
          coalesce(s.units_sold,0) units_sold,
          coalesce(s.revenue_irr,0) revenue_irr
        from events e full join sales s on s.product_id=e.product_id
      )
      select c.product_id,p.title,c.views::text,c.add_to_carts::text,
        c.units_sold::text,c.revenue_irr::text
      from combined c join product p on p.id=c.product_id
      order by c.revenue_irr desc,c.views desc,c.product_id
      limit 10
    `.execute(tx)
  ).rows;

  const sessions7d = count(row.sessions_7d);
  const purchases7d = count(row.purchases_7d);
  return {
    productsTotal: count(row.products_total),
    activeProducts: count(row.active_products),
    inactiveProducts: count(row.inactive_products),
    skusEnabled: count(row.skus_enabled),
    skusWithCurrentPrice: count(row.skus_with_current_price),
    skusInStock: count(row.skus_in_stock),
    skusOutOfStock: count(row.skus_out_of_stock),
    inventoryAccounts: count(row.inventory_accounts),
    availableUnits: count(row.available_units),
    ordersToday: count(row.orders_today),
    orders7d: count(row.orders_7d),
    orders30d: count(row.orders_30d),
    revenueTodayIrr: row.revenue_today_irr,
    revenue7dIrr: row.revenue_7d_irr,
    revenue30dIrr: row.revenue_30d_irr,
    aov30dIrr: row.aov_30d_irr,
    sessions7d,
    productViews7d: count(row.product_views_7d),
    addToCarts7d: count(row.add_to_carts_7d),
    checkoutStarts7d: count(row.checkout_starts_7d),
    purchases7d,
    conversionRate7d: percentage(purchases7d, sessions7d),
    topProducts: topRows.map((item) => ({
      productId: item.product_id,
      title: item.title,
      views: count(item.views),
      addToCarts: count(item.add_to_carts),
      unitsSold: count(item.units_sold),
      revenueIrr: item.revenue_irr,
    })),
  };
}

export async function marketing(tx: TransactionContext): Promise<Schemas['MarketingDashboard']> {
  const row = (
    await sql<{
      active_brands: string;
      active_categories: string;
      active_products: string;
      products_with_primary_media: string;
      active_product_routes: string;
      indexable_product_routes: string;
      seo_missing_title: string;
      seo_missing_description: string;
      discoverable_products: string;
      page_views_7d: string;
      search_queries_7d: string;
      no_result_searches_7d: string;
      product_impressions_7d: string;
      product_clicks_7d: string;
      promotion_impressions_7d: string;
      promotion_clicks_7d: string;
      collection_impressions_7d: string;
      collection_clicks_7d: string;
    }>`
      select
        (select count(*) from brand where status='active')::text as active_brands,
        (select count(*) from category where status='active')::text as active_categories,
        (select count(*) from product where active)::text as active_products,
        (select count(distinct pm.product_id) from product_media pm
          join product p on p.id=pm.product_id and p.active where pm.is_primary=true)::text
          as products_with_primary_media,
        (select count(*) from route_claim r join product p on p.id=r.product_id
          where r.kind='product' and r.status='active' and p.active)::text as active_product_routes,
        (select count(*) from route_claim r join product p on p.id=r.product_id and p.active
          join seo_metadata m on m.route_id=r.id
          where r.kind='product' and r.status='active' and m.indexable=true)::text
          as indexable_product_routes,
        (select count(*) from route_claim r join product p on p.id=r.product_id and p.active
          join seo_metadata m on m.route_id=r.id
          where r.kind='product' and r.status='active' and (m.title is null or btrim(m.title)=''))::text
          as seo_missing_title,
        (select count(*) from route_claim r join product p on p.id=r.product_id and p.active
          join seo_metadata m on m.route_id=r.id
          where r.kind='product' and r.status='active'
            and (m.description is null or btrim(m.description)=''))::text as seo_missing_description,
        (select count(*) from product p where p.active
          and exists(select 1 from product_media pm where pm.product_id=p.id and pm.is_primary=true)
          and exists(select 1 from route_claim r join seo_metadata m on m.route_id=r.id
            where r.product_id=p.id and r.kind='product' and r.status='active' and m.indexable=true)
        )::text as discoverable_products,
        (select count(*) from storefront_analytics_event
          where event_type='page_view' and occurred_at>=now()-interval '7 days')::text as page_views_7d,
        (select count(*) from search_query_event
          where occurred_at>=now()-interval '7 days')::text as search_queries_7d,
        (select count(*) from search_query_event
          where query_state='no_results' and occurred_at>=now()-interval '7 days')::text
          as no_result_searches_7d,
        (select count(*) from storefront_analytics_event
          where event_type='product_impression' and occurred_at>=now()-interval '7 days')::text
          as product_impressions_7d,
        (select count(*) from storefront_analytics_event
          where event_type='product_click' and occurred_at>=now()-interval '7 days')::text
          as product_clicks_7d,
        (select count(*) from storefront_analytics_event
          where event_type='promotion_impression' and occurred_at>=now()-interval '7 days')::text
          as promotion_impressions_7d,
        (select count(*) from storefront_analytics_event
          where event_type='promotion_click' and occurred_at>=now()-interval '7 days')::text
          as promotion_clicks_7d,
        (select count(*) from storefront_analytics_event
          where event_type='collection_impression' and occurred_at>=now()-interval '7 days')::text
          as collection_impressions_7d,
        (select count(*) from storefront_analytics_event
          where event_type='collection_click' and occurred_at>=now()-interval '7 days')::text
          as collection_clicks_7d
    `.execute(tx)
  ).rows[0];
  if (!row) throw new Error('Reporting row missing');

  const topSearchRows = (
    await sql<{ query: string; count: string; result_count: string }>`
      select normalized_query query,count(*)::text,
        max(result_count)::text result_count
      from search_query_event
      where occurred_at>=now()-interval '7 days'
      and normalized_query <> '[redacted]'
      group by normalized_query
      order by count(*) desc,normalized_query
      limit 10
    `.execute(tx)
  ).rows;
  const zeroSearchRows = (
    await sql<{ query: string; count: string; result_count: string }>`
      select normalized_query query,count(*)::text,
        max(result_count)::text result_count
      from search_query_event
      where query_state='no_results' and occurred_at>=now()-interval '7 days'
      and normalized_query <> '[redacted]'
      group by normalized_query
      order by count(*) desc,normalized_query
      limit 10
    `.execute(tx)
  ).rows;

  const sourceRows = await acquisitionSources(tx);
  const searchQueries7d = count(row.search_queries_7d);
  const noResultSearches7d = count(row.no_result_searches_7d);
  const productImpressions7d = count(row.product_impressions_7d);
  const productClicks7d = count(row.product_clicks_7d);
  const promotionImpressions7d = count(row.promotion_impressions_7d);
  const promotionClicks7d = count(row.promotion_clicks_7d);
  const collectionImpressions7d = count(row.collection_impressions_7d);
  const collectionClicks7d = count(row.collection_clicks_7d);

  return {
    activeBrands: count(row.active_brands),
    activeCategories: count(row.active_categories),
    activeProducts: count(row.active_products),
    productsWithPrimaryMedia: count(row.products_with_primary_media),
    activeProductRoutes: count(row.active_product_routes),
    indexableProductRoutes: count(row.indexable_product_routes),
    seoMissingTitle: count(row.seo_missing_title),
    seoMissingDescription: count(row.seo_missing_description),
    discoverableProducts: count(row.discoverable_products),
    pageViews7d: count(row.page_views_7d),
    searchQueries7d,
    noResultSearches7d,
    searchNoResultRate7d: percentage(noResultSearches7d, searchQueries7d),
    productImpressions7d,
    productClicks7d,
    productCtr7d: percentage(productClicks7d, productImpressions7d),
    promotionImpressions7d,
    promotionClicks7d,
    promotionCtr7d: percentage(promotionClicks7d, promotionImpressions7d),
    collectionImpressions7d,
    collectionClicks7d,
    collectionCtr7d: percentage(collectionClicks7d, collectionImpressions7d),
    topSearches: topSearchRows.map((item) => ({
      query: item.query,
      count: count(item.count),
      resultCount: count(item.result_count),
    })),
    zeroResultSearches: zeroSearchRows.map((item) => ({
      query: item.query,
      count: count(item.count),
      resultCount: count(item.result_count),
    })),
    acquisitionSources7d: sourceRows,
  };
}
