import { sql } from 'kysely';
import type { Schemas } from '../../foundation/records.js';
import { DomainError } from '../../foundation/domain-error.js';
import type { TransactionContext } from '../../foundation/transaction.js';

type FunnelCounts = {
  cart: number;
  recipient: number;
  shipping: number;
  review: number;
  orderCreated: number;
  paymentInitiated: number;
  paid: number;
};

function safeCount(value: string | number | bigint | null | undefined): number {
  const result = Number(value ?? 0);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error('Unsafe funnel count');
  return result;
}

function percentage(numerator: number, denominator: number): number {
  if (!denominator) return 0;
  return Math.round((numerator / denominator) * 10000) / 100;
}

export function checkoutFunnelStages(counts: FunnelCounts): Schemas['CheckoutFunnelStage'][] {
  const ordered: Array<[Schemas['CheckoutFunnelStage']['stage'], number]> = [
    ['cart', counts.cart],
    ['recipient', counts.recipient],
    ['shipping', counts.shipping],
    ['review', counts.review],
    ['order_created', counts.orderCreated],
    ['payment_initiated', counts.paymentInitiated],
    ['paid', counts.paid],
  ];

  return ordered.map(([stage, sessions], index) => {
    const previous = index === 0 ? sessions : ordered[index - 1]![1];
    return {
      stage,
      sessions,
      conversionFromPreviousPct: index === 0 ? 100 : percentage(sessions, previous),
      conversionFromStartPct: percentage(sessions, counts.cart),
      dropoffFromPrevious: index === 0 ? 0 : Math.max(0, previous - sessions),
    };
  });
}

export async function checkoutFunnel(
  tx: TransactionContext,
  query: Record<string, unknown>,
): Promise<Schemas['CheckoutFunnelReport']> {
  const days = typeof query['days'] === 'number' ? query['days'] : 7;
  if (![1, 7, 30].includes(days)) throw new DomainError('ValidationError');

  const row = (
    await sql<{
      cart_sessions: string;
      recipient_sessions: string;
      shipping_sessions: string;
      review_sessions: string;
      order_created_sessions: string;
      payment_initiated_sessions: string;
      paid_sessions: string;
      failed_sessions: string;
      cancelled_sessions: string;
      open_sessions: string;
    }>`
      with scoped_events as (
        select session_id,event_type,resource_id,properties
        from storefront_analytics_event
        where occurred_at>=now()-make_interval(days=>${days})
      ),
      stage_sessions as (
        select session_id,
          bool_or(event_type='cart_view') as cart,
          bool_or(event_type='checkout_start') as recipient,
          bool_or(event_type='checkout_step' and properties->>'step'='details_completed')
            as shipping,
          bool_or(event_type='checkout_step' and properties->>'step'='review_ready')
            as review
        from scoped_events
        group by session_id
      ),
      order_events as (
        select distinct session_id,resource_id as order_id
        from scoped_events
        where event_type='checkout_step'
          and properties->>'step'='order_created'
          and resource_id is not null
      ),
      payment_sessions as (
        select distinct oe.session_id
        from order_events oe
        join payment p on p.order_id=oe.order_id
        join payment_attempt pa on pa.payment_id=p.id
      ),
      outcome as (
        select
          count(distinct oe.session_id) filter(where o.payment_status='paid')::text paid_sessions,
          count(distinct oe.session_id) filter(where o.payment_status='failed')::text failed_sessions,
          count(distinct oe.session_id) filter(where o.status='cancelled')::text cancelled_sessions,
          count(distinct oe.session_id) filter(
            where o.status<>'cancelled' and o.payment_status not in ('paid','failed')
          )::text open_sessions
        from order_events oe
        join commerce_order o on o.id=oe.order_id
      )
      select
        (select count(*) from stage_sessions where cart)::text cart_sessions,
        (select count(*) from stage_sessions where recipient)::text recipient_sessions,
        (select count(*) from stage_sessions where shipping)::text shipping_sessions,
        (select count(*) from stage_sessions where review)::text review_sessions,
        (select count(distinct session_id) from order_events)::text order_created_sessions,
        (select count(*) from payment_sessions)::text payment_initiated_sessions,
        coalesce((select paid_sessions from outcome),'0')::text paid_sessions,
        coalesce((select failed_sessions from outcome),'0')::text failed_sessions,
        coalesce((select cancelled_sessions from outcome),'0')::text cancelled_sessions,
        coalesce((select open_sessions from outcome),'0')::text open_sessions
    `.execute(tx)
  ).rows[0];

  if (!row) throw new Error('Checkout funnel row missing');

  const counts: FunnelCounts = {
    cart: safeCount(row.cart_sessions),
    recipient: safeCount(row.recipient_sessions),
    shipping: safeCount(row.shipping_sessions),
    review: safeCount(row.review_sessions),
    orderCreated: safeCount(row.order_created_sessions),
    paymentInitiated: safeCount(row.payment_initiated_sessions),
    paid: safeCount(row.paid_sessions),
  };

  return {
    windowDays: days as 1 | 7 | 30,
    stages: checkoutFunnelStages(counts),
    outcomes: {
      orderCreatedSessions: counts.orderCreated,
      paymentInitiatedSessions: counts.paymentInitiated,
      paidSessions: counts.paid,
      failedSessions: safeCount(row.failed_sessions),
      cancelledSessions: safeCount(row.cancelled_sessions),
      openSessions: safeCount(row.open_sessions),
    },
  };
}
