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
  const raw: Array<[Schemas['CheckoutFunnelStage']['stage'], number]> = [
    ['cart', counts.cart],
    ['recipient', counts.recipient],
    ['shipping', counts.shipping],
    ['review', counts.review],
    ['order_created', counts.orderCreated],
    ['payment_initiated', counts.paymentInitiated],
    ['paid', counts.paid],
  ];
  const ordered: Array<[Schemas['CheckoutFunnelStage']['stage'], number]> = [];
  for (const [stage, sessions] of raw) {
    const previous = ordered.at(-1)?.[1];
    ordered.push([stage, previous === undefined ? sessions : Math.min(previous, sessions)]);
  }

  return ordered.map(([stage, sessions], index) => {
    const previous = index === 0 ? sessions : ordered[index - 1]![1];
    return {
      stage,
      sessions,
      conversionFromPreviousPct: index === 0 ? 100 : percentage(sessions, previous),
      conversionFromStartPct: percentage(sessions, ordered[0]![1]),
      dropoffFromPrevious: index === 0 ? 0 : previous - sessions,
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
      reach_cart_sessions: string;
      reach_recipient_sessions: string;
      reach_shipping_sessions: string;
      reach_review_sessions: string;
      reach_order_created_sessions: string;
      reach_payment_initiated_sessions: string;
      reach_paid_sessions: string;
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
        select session_id,event_type,properties,occurred_at
        from storefront_analytics_event
        where occurred_at>=now()-make_interval(days=>${days})
      ),
      event_times as (
        select session_id,
          min(occurred_at) filter(where event_type='cart_view') cart_at,
          min(occurred_at) filter(where event_type='checkout_start') recipient_at,
          min(occurred_at) filter(
            where event_type='checkout_step' and properties->>'step'='details_completed'
          ) shipping_at,
          min(occurred_at) filter(
            where event_type='checkout_step' and properties->>'step'='review_ready'
          ) review_at
        from scoped_events
        group by session_id
      ),
      sequenced as (
        select *,
          cart_at is not null cart_ok,
          cart_at is not null and recipient_at>=cart_at recipient_ok,
          cart_at is not null and recipient_at>=cart_at and shipping_at>=recipient_at shipping_ok,
          cart_at is not null and recipient_at>=cart_at and shipping_at>=recipient_at
            and review_at>=shipping_at review_ok
        from event_times
      ),
      trusted_orders as (
        select a.session_id,a.order_id,a.created_at,o.status,o.payment_status
        from checkout_order_attribution a
        join commerce_order o on o.id=a.order_id
        where a.created_at>=now()-make_interval(days=>${days})
      ),
      trusted_payment_sessions as (
        select distinct t.session_id
        from trusted_orders t
        join payment p on p.order_id=t.order_id
        join payment_attempt pa on pa.payment_id=p.id
      ),
      ordered_orders as (
        select distinct t.session_id,t.order_id,t.status,t.payment_status
        from trusted_orders t
        join sequenced s on s.session_id=t.session_id
        where s.review_ok and t.created_at>=s.review_at
      ),
      ordered_payment_sessions as (
        select distinct o.session_id
        from ordered_orders o
        join payment p on p.order_id=o.order_id
        join payment_attempt pa on pa.payment_id=p.id
      ),
      ordered_paid_sessions as (
        select distinct o.session_id
        from ordered_orders o
        join payment p on p.order_id=o.order_id
        join payment_attempt pa on pa.payment_id=p.id
        where o.payment_status='paid'
      ),
      outcome as (
        select
          count(distinct session_id) filter(where payment_status='paid')::text paid_sessions,
          count(distinct session_id) filter(where payment_status='failed')::text failed_sessions,
          count(distinct session_id) filter(where status='cancelled')::text cancelled_sessions,
          count(distinct session_id) filter(
            where status<>'cancelled' and payment_status not in ('paid','failed')
          )::text open_sessions
        from trusted_orders
      )
      select
        (select count(*) from event_times where cart_at is not null)::text reach_cart_sessions,
        (select count(*) from event_times where recipient_at is not null)::text reach_recipient_sessions,
        (select count(*) from event_times where shipping_at is not null)::text reach_shipping_sessions,
        (select count(*) from event_times where review_at is not null)::text reach_review_sessions,
        (select count(distinct session_id) from trusted_orders)::text reach_order_created_sessions,
        (select count(*) from trusted_payment_sessions)::text reach_payment_initiated_sessions,
        (select count(distinct session_id) from trusted_orders where payment_status='paid')::text
          reach_paid_sessions,
        (select count(*) from sequenced where cart_ok)::text cart_sessions,
        (select count(*) from sequenced where recipient_ok)::text recipient_sessions,
        (select count(*) from sequenced where shipping_ok)::text shipping_sessions,
        (select count(*) from sequenced where review_ok)::text review_sessions,
        (select count(distinct session_id) from ordered_orders)::text order_created_sessions,
        (select count(*) from ordered_payment_sessions)::text payment_initiated_sessions,
        (select count(*) from ordered_paid_sessions)::text paid_sessions,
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
    definitionVersion: 'sequential-v2',
    windowDays: days as 1 | 7 | 30,
    reach: {
      cartSessions: safeCount(row.reach_cart_sessions),
      recipientSessions: safeCount(row.reach_recipient_sessions),
      shippingSessions: safeCount(row.reach_shipping_sessions),
      reviewSessions: safeCount(row.reach_review_sessions),
      orderCreatedSessions: safeCount(row.reach_order_created_sessions),
      paymentInitiatedSessions: safeCount(row.reach_payment_initiated_sessions),
      paidSessions: safeCount(row.reach_paid_sessions),
    },
    stages: checkoutFunnelStages(counts),
    outcomes: {
      orderCreatedSessions: safeCount(row.reach_order_created_sessions),
      paymentInitiatedSessions: safeCount(row.reach_payment_initiated_sessions),
      paidSessions: safeCount(row.reach_paid_sessions),
      failedSessions: safeCount(row.failed_sessions),
      cancelledSessions: safeCount(row.cancelled_sessions),
      openSessions: safeCount(row.open_sessions),
    },
  };
}
