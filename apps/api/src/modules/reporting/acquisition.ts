import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';

export type AcquisitionSourceMetric = {
  source: string;
  medium: string;
  campaign: string | null;
  sessions: number;
  addToCartSessions: number;
  checkoutSessions: number;
  registrations: number;
  orders: number;
  paidOrders: number;
  paidSessions: number;
  revenueIrr: string;
  conversionRate: number;
};

type Row = {
  source: string;
  medium: string;
  campaign: string | null;
  sessions: string;
  add_to_cart_sessions: string;
  checkout_sessions: string;
  registrations: string;
  orders: string;
  paid_orders: string;
  paid_sessions: string;
  revenue_irr: string;
};

function safeCount(value: string): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0) throw new Error('Unsafe acquisition count');
  return number;
}

/**
 * First-party seven-day landing cohort. Source assignment is last non-direct
 * touch within the measured browser session; never a claim of platform clicks.
 * Revenue comes exclusively from paid commerce_order rows.
 */
export async function acquisitionSources(
  tx: TransactionContext,
): Promise<AcquisitionSourceMetric[]> {
  const rows = (
    await sql<Row>`
      with landing_events as (
        select id,session_id,occurred_at,
          coalesce(nullif(properties->>'source',''),'unknown') source,
          coalesce(nullif(properties->>'medium',''),'unknown') medium,
          nullif(properties->>'campaign','') campaign
        from storefront_analytics_event
        where event_type='page_view'
          and occurred_at>=now()-interval '7 days'
      ),
      landings as (
        select distinct on(session_id) session_id,source,medium,campaign
        from landing_events
        order by session_id,
          case when source not in ('direct','unknown') then 0 else 1 end,
          occurred_at desc,id desc
      ),
      added as (
        select distinct session_id from storefront_analytics_event
        where event_type='add_to_cart' and occurred_at>=now()-interval '7 days'
      ),
      checked as (
        select distinct session_id from storefront_analytics_event
        where event_type='checkout_start' and occurred_at>=now()-interval '7 days'
      ),
      signed_up as (
        select session_id,count(*)::bigint registrations
        from customer_signup_attribution
        where created_at>=now()-interval '7 days'
        group by session_id
      ),
      ordered as (
        select a.session_id,
          count(*)::bigint orders,
          count(*) filter(where o.payment_status='paid')::bigint paid_orders,
          coalesce(sum(o.total_irr) filter(where o.payment_status='paid'),0)::numeric revenue_irr
        from checkout_order_attribution a
        join commerce_order o on o.id=a.order_id
        where a.created_at>=now()-interval '7 days'
        group by a.session_id
      )
      select l.source,l.medium,l.campaign,
        count(*)::text sessions,
        count(a.session_id)::text add_to_cart_sessions,
        count(c.session_id)::text checkout_sessions,
        coalesce(sum(s.registrations),0)::text registrations,
        coalesce(sum(o.orders),0)::text orders,
        coalesce(sum(o.paid_orders),0)::text paid_orders,
        count(*) filter(where o.paid_orders>0)::text paid_sessions,
        coalesce(sum(o.revenue_irr),0)::text revenue_irr
      from landings l
      left join added a on a.session_id=l.session_id
      left join checked c on c.session_id=l.session_id
      left join signed_up s on s.session_id=l.session_id
      left join ordered o on o.session_id=l.session_id
      group by l.source,l.medium,l.campaign
      order by sum(coalesce(o.revenue_irr,0)) desc,count(*) desc,l.source,l.medium,l.campaign
      limit 30
    `.execute(tx)
  ).rows;

  return rows.map((row) => {
    const sessions = safeCount(row.sessions);
    const paidSessions = safeCount(row.paid_sessions);
    return {
      source: row.source,
      medium: row.medium,
      campaign: row.campaign,
      sessions,
      addToCartSessions: safeCount(row.add_to_cart_sessions),
      checkoutSessions: safeCount(row.checkout_sessions),
      registrations: safeCount(row.registrations),
      orders: safeCount(row.orders),
      paidOrders: safeCount(row.paid_orders),
      paidSessions,
      revenueIrr: row.revenue_irr,
      conversionRate: sessions ? Math.round((paidSessions / sessions) * 10000) / 100 : 0,
    };
  });
}
