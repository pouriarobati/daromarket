import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError } from '../../foundation/domain-error.js';
import { appendEvent, audit, type Schemas } from '../../foundation/records.js';
import type { CursorPosition } from '../../foundation/cursor.js';
import { serviceActor, type Actor, type TransactionContext } from '../../foundation/transaction.js';
import { commitHeldReservation, restoreCommittedReservation } from '../inventory/reservations.js';
import { createNotification } from '../notification/application.js';
import { enqueueSms } from '../notification/sms-outbox.js';

type PaymentRow = {
  id: string;
  version: string;
  order_id: string;
  order_number: string;
  amount_irr: string;
  state: Schemas['PaymentAdmin']['state'];
  created_at: Date;
  updated_at: Date;
};

function paymentView(row: PaymentRow): Schemas['PaymentAdmin'] {
  return {
    id: row.id,
    version: String(row.version),
    orderId: row.order_id,
    orderNumber: row.order_number,
    amountIrr: String(row.amount_irr),
    currency: 'IRR',
    state: row.state,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function createAttempt(
  tx: TransactionContext,
  orderId: string,
  providerCode: string,
  idempotencyKey: string,
): Promise<Schemas['PaymentAttemptAdmin']> {
  if (!/^[a-z][a-z0-9_.-]{1,63}$/.test(providerCode)) throw new DomainError('ValidationError');
  const order = (
    await sql<{ total_irr: string; payment_status: string }>`
      select total_irr::text,payment_status
      from commerce_order where id=${orderId} for update
    `.execute(tx)
  ).rows[0];
  if (!order) throw new DomainError('ResourceNotFound');
  if (order.payment_status === 'paid' || order.payment_status === 'refunded')
    throw new DomainError('Conflict', { reasonCode: 'OrderAlreadyPaid' });

  let payment = (
    await sql<{ id: string; state: string }>`
      select id,state from payment where order_id=${orderId} for update
    `.execute(tx)
  ).rows[0];
  if (!payment) {
    payment = { id: randomUUID(), state: 'pending' };
    await sql`
      insert into payment(id,order_id,amount_irr,state)
      values(${payment.id},${orderId},${order.total_irr},'pending')
    `.execute(tx);
  } else if (payment.state === 'captured' || payment.state === 'refunded') {
    throw new DomainError('Conflict', { reasonCode: 'PaymentTerminal' });
  } else if (payment.state === 'failed') {
    await sql`
      update payment set state='pending',version=version+1,updated_at=now()
      where id=${payment.id}
    `.execute(tx);
  }

  // A single payable Zibal reference per Order: a refreshed browser must not
  // create another live gateway charge while the previous one is unresolved.
  if (providerCode === 'zibal') {
    const active = (
      await sql<{
        id: string;
        attempt_no: number;
        state: Schemas['PaymentAttemptAdmin']['state'];
        provider_code: string;
        provider_reference: string | null;
        failure_code: string | null;
        created_at: Date;
        completed_at: Date | null;
      }>`
        select id,attempt_no,state,provider_code,provider_reference,failure_code,
          created_at,completed_at
        from payment_attempt
        where payment_id=${payment.id} and provider_code='zibal'
          and state in ('created','redirect_pending','authorized')
        order by attempt_no desc
        limit 1
      `.execute(tx)
    ).rows[0];
    if (active)
      return {
        id: active.id,
        paymentId: payment.id,
        attemptNo: active.attempt_no,
        providerCode: active.provider_code,
        state: active.state,
        providerReference: active.provider_reference,
        failureCode: active.failure_code,
        createdAt: active.created_at.toISOString(),
        completedAt: active.completed_at?.toISOString() ?? null,
      };
  }

  const existing = (
    await sql<{
      id: string;
      attempt_no: number;
      state: Schemas['PaymentAttemptAdmin']['state'];
      provider_code: string;
      provider_reference: string | null;
      failure_code: string | null;
      created_at: Date;
      completed_at: Date | null;
    }>`
      select id,attempt_no,state,provider_code,provider_reference,failure_code,
        created_at,completed_at
      from payment_attempt
      where payment_id=${payment.id} and idempotency_key=${idempotencyKey}
    `.execute(tx)
  ).rows[0];
  if (existing)
    return {
      id: existing.id,
      paymentId: payment.id,
      attemptNo: existing.attempt_no,
      providerCode: existing.provider_code,
      state: existing.state,
      providerReference: existing.provider_reference,
      failureCode: existing.failure_code,
      createdAt: existing.created_at.toISOString(),
      completedAt: existing.completed_at?.toISOString() ?? null,
    };

  const attemptNo = (
    await sql<{ value: number }>`
      select coalesce(max(attempt_no),0)::int+1 value
      from payment_attempt where payment_id=${payment.id}
    `.execute(tx)
  ).rows[0]!.value;
  if (attemptNo > 10) throw new DomainError('RateLimited');

  const id = randomUUID();
  const row = (
    await sql<{ created_at: Date }>`
      insert into payment_attempt(
        id,payment_id,attempt_no,provider_code,idempotency_key
      ) values(
        ${id},${payment.id},${attemptNo},${providerCode},${idempotencyKey}
      ) returning created_at
    `.execute(tx)
  ).rows[0]!;
  return {
    id,
    paymentId: payment.id,
    attemptNo,
    providerCode,
    state: 'created',
    providerReference: null,
    failureCode: null,
    createdAt: row.created_at.toISOString(),
    completedAt: null,
  };
}

export async function persistZibalReference(
  tx: TransactionContext,
  attemptId: string,
  reference: string,
): Promise<string> {
  const row = (
    await sql<{ provider_reference: string | null; state: string }>`
    select provider_reference,state from payment_attempt
    where id=${attemptId} and provider_code='zibal' for update
  `.execute(tx)
  ).rows[0];
  if (!row) throw new DomainError('ResourceNotFound');
  if (row.provider_reference) {
    if (row.state !== 'redirect_pending') throw new DomainError('Conflict');
    return row.provider_reference;
  }
  if (row.state !== 'created') throw new DomainError('Conflict');
  await sql`
    update payment_attempt
    set state='redirect_pending',provider_reference=${reference}
    where id=${attemptId} and provider_code='zibal' and state='created'
  `.execute(tx);
  return reference;
}

export async function zibalCallbackAmount(
  tx: TransactionContext,
  checkoutId: string,
  attemptId: string,
  trackId: string,
): Promise<{ amountIrr: string; paymentState: string } | null> {
  const row = (
    await sql<{ amount_irr: string; payment_state: string }>`
    select p.amount_irr::text,p.state as payment_state
    from payment_attempt a
    join payment p on p.id=a.payment_id
    join checkout_attempt c on c.order_id=p.order_id
    where a.id=${attemptId} and a.provider_code='zibal'
      and a.provider_reference=${trackId} and c.id=${checkoutId}
      and a.state in ('redirect_pending','captured')
  `.execute(tx)
  ).rows[0];
  return row ? { amountIrr: row.amount_irr, paymentState: row.payment_state } : null;
}

export async function applyProviderEvent(
  tx: TransactionContext,
  input: {
    providerCode: string;
    externalEventId: string;
    attemptId: string;
    providerReference: string;
    outcome: 'authorized' | 'captured' | 'failed';
    payloadHash: string;
    failureCode?: string | null;
  },
): Promise<Schemas['PaymentDetailAdmin']> {
  const inserted = await sql<{ id: string }>`
    insert into payment_provider_event(
      id,provider_code,external_event_id,attempt_id,outcome,payload_hash
    ) values(
      ${randomUUID()},${input.providerCode},${input.externalEventId},
      ${input.attemptId},${input.outcome},${input.payloadHash}
    ) on conflict(provider_code,external_event_id) do nothing
    returning id
  `.execute(tx);

  const attempt = (
    await sql<{ payment_id: string; provider_code: string }>`
      select payment_id,provider_code from payment_attempt
      where id=${input.attemptId} for update
    `.execute(tx)
  ).rows[0];
  if (!attempt) throw new DomainError('ResourceNotFound');
  if (attempt.provider_code !== input.providerCode)
    throw new DomainError('Conflict', { reasonCode: 'PaymentProviderMismatch' });

  const payment = (
    await sql<{ id: string; order_id: string; state: string; amount_irr: string }>`
      select id,order_id,state,amount_irr::text from payment
      where id=${attempt.payment_id} for update
    `.execute(tx)
  ).rows[0]!;
  if (!inserted.rows.length) return getPayment(tx, payment.id);
  if (payment.state === 'captured' || payment.state === 'refunded')
    return getPayment(tx, payment.id);

  const actor = serviceActor('payment-provider.' + input.providerCode);

  if (input.outcome === 'failed') {
    await sql`
      update payment_attempt
      set state='failed',provider_reference=${input.providerReference},
        failure_code=${input.failureCode ?? 'provider_failed'},completed_at=now()
      where id=${input.attemptId}
    `.execute(tx);
    await sql`
      update payment set state='failed',version=version+1,updated_at=now()
      where id=${payment.id}
    `.execute(tx);
    await sql`
      update commerce_order
      set payment_status='failed',version=version+1,updated_at=now()
      where id=${payment.order_id} and payment_status not in ('paid','refunded')
    `.execute(tx);
    await audit(
      tx,
      actor,
      'payment.failed',
      'Payment',
      payment.id,
      ['state'],
      input.failureCode ?? null,
    );
    await appendEvent(tx, actor, 'payment.failed.v1', 'Payment', payment.id, '1', {
      paymentId: payment.id,
      orderId: payment.order_id,
      attemptId: input.attemptId,
      providerCode: input.providerCode,
    });
    await createNotification(tx, {
      dedupeKey: 'payment-failed:' + input.providerCode + ':' + input.externalEventId,
      severity: 'error',
      title: 'پرداخت ناموفق',
      body:
        'پرداخت سفارش با خطای ' +
        (input.failureCode ?? 'provider_failed') +
        ' ناموفق شد و نیاز به بررسی دارد.',
      audienceCapability: 'order.read',
      resourceType: 'Order',
      resourceId: payment.order_id,
    });
    return getPayment(tx, payment.id);
  }

  if (input.outcome === 'authorized') {
    await sql`
      update payment_attempt
      set state='authorized',provider_reference=${input.providerReference}
      where id=${input.attemptId}
    `.execute(tx);
    await sql`
      update payment set state='authorized',version=version+1,updated_at=now()
      where id=${payment.id}
    `.execute(tx);
    await sql`
      update commerce_order
      set payment_status='authorized',version=version+1,updated_at=now()
      where id=${payment.order_id} and payment_status in ('unpaid','failed')
    `.execute(tx);
    return getPayment(tx, payment.id);
  }

  const order = (
    await sql<{ reservation_id: string; status: string; total_irr: string }>`
      select reservation_id,status,total_irr::text from commerce_order
      where id=${payment.order_id} for update
    `.execute(tx)
  ).rows[0]!;
  if (order.total_irr !== payment.amount_irr) throw new Error('Payment amount invariant violated');

  const reservation = (
    await sql<{ state: string }>`
      select state from inventory_reservation where id=${order.reservation_id} for update
    `.execute(tx)
  ).rows[0];
  if (!reservation) throw new Error('Payment reservation invariant violated');
  const reconciliationRequired = !['held', 'committed'].includes(reservation.state);
  if (reservation.state === 'held') await commitHeldReservation(tx, order.reservation_id);
  await sql`
    update payment_attempt
    set state='captured',provider_reference=${input.providerReference},
      failure_code=null,completed_at=now()
    where id=${input.attemptId}
  `.execute(tx);
  await sql`
    update payment set state='captured',version=version+1,updated_at=now()
    where id=${payment.id}
  `.execute(tx);
  await sql`
    update commerce_order
    set payment_status='paid',
      status=case
        when status='pending' and ${!reconciliationRequired} then 'confirmed'
        else status
      end,
      version=version+1,updated_at=now()
    where id=${payment.order_id}
  `.execute(tx);

  if (order.status === 'pending' && !reconciliationRequired)
    await sql`
      insert into order_status_history(
        id,order_id,from_status,to_status,reason,
        actor_principal_id,actor_service_code
      ) values(
        ${randomUUID()},${payment.order_id},'pending','confirmed',
        'Payment captured',null,${actor.serviceCode}
      )
    `.execute(tx);

  await audit(tx, actor, 'payment.captured', 'Payment', payment.id, ['state'], null);
  if (!reconciliationRequired) await enqueueSms(tx, 'payment_confirmed', 'payment', payment.id);
  await appendEvent(tx, actor, 'payment.captured.v1', 'Payment', payment.id, '1', {
    paymentId: payment.id,
    orderId: payment.order_id,
    attemptId: input.attemptId,
    providerCode: input.providerCode,
  });
  if (reconciliationRequired) {
    await audit(
      tx,
      actor,
      'payment.captured.reconciliation_required',
      'Payment',
      payment.id,
      ['state', 'reservation'],
      'Reservation state ' + reservation.state,
    );
    await createNotification(tx, {
      dedupeKey:
        'payment-captured-reconciliation:' + input.providerCode + ':' + input.externalEventId,
      severity: 'error',
      title: 'پرداخت ثبت شد؛ سفارش نیاز به بررسی دارد',
      body: 'پرداخت توسط درگاه Capture شده اما رزرو موجودی دیگر قابل Commit نیست. سفارش باید قبل از هر اقدام جبرانی به‌صورت دستی بررسی شود.',
      audienceCapability: 'order.transition',
      resourceType: 'Order',
      resourceId: payment.order_id,
    });
  }
  return getPayment(tx, payment.id);
}

export async function requestRefund(
  tx: TransactionContext,
  actor: Actor,
  orderId: string,
  reason: string,
): Promise<Schemas['PaymentRefundAdmin']> {
  const payment = (
    await sql<{ id: string; amount_irr: string; state: string }>`
      select id,amount_irr::text,state from payment where order_id=${orderId} for update
    `.execute(tx)
  ).rows[0];
  if (!payment) throw new DomainError('ResourceNotFound');
  if (payment.state === 'refund_pending') {
    const existing = (
      await sql<{
        id: string;
        amount_irr: string;
        state: Schemas['PaymentRefundAdmin']['state'];
        reason: string;
        provider_refund_reference: string | null;
        failure_code: string | null;
        created_at: Date;
        completed_at: Date | null;
      }>`select id,amount_irr::text,state,reason,provider_refund_reference,failure_code,created_at,completed_at
          from payment_refund where payment_id=${payment.id}`.execute(tx)
    ).rows[0]!;
    return refundView(payment.id, existing);
  }
  if (payment.state !== 'captured') throw new DomainError('InvalidStateTransition');

  const prior = (
    await sql<{
      id: string;
      amount_irr: string;
      state: Schemas['PaymentRefundAdmin']['state'];
      reason: string;
      provider_refund_reference: string | null;
      failure_code: string | null;
      created_at: Date;
      completed_at: Date | null;
    }>`
      select id,amount_irr::text,state,reason,provider_refund_reference,
        failure_code,created_at,completed_at
      from payment_refund where payment_id=${payment.id} for update
    `.execute(tx)
  ).rows[0];
  if (prior) {
    await sql`
      update payment_refund
      set state='pending',reason=${reason},provider_refund_reference=null,
        failure_code=null,completed_at=null,
        actor_principal_id=${actor.principalId},actor_service_code=${actor.serviceCode}
      where id=${prior.id}
    `.execute(tx);
    await sql`
      update payment set state='refund_pending',version=version+1,updated_at=now()
      where id=${payment.id}
    `.execute(tx);
    await sql`
      update commerce_order set payment_status='refund_pending',version=version+1,updated_at=now()
      where id=${orderId}
    `.execute(tx);
    await audit(tx, actor, 'payment.refund.requested', 'Payment', payment.id, ['state'], reason);
    const retried = (
      await sql<{
        id: string;
        amount_irr: string;
        state: Schemas['PaymentRefundAdmin']['state'];
        reason: string;
        provider_refund_reference: string | null;
        failure_code: string | null;
        created_at: Date;
        completed_at: Date | null;
      }>`
        select id,amount_irr::text,state,reason,provider_refund_reference,
          failure_code,created_at,completed_at
        from payment_refund where id=${prior.id}
      `.execute(tx)
    ).rows[0]!;
    return refundView(payment.id, retried);
  }

  const id = randomUUID();
  const row = (
    await sql<{
      amount_irr: string;
      state: Schemas['PaymentRefundAdmin']['state'];
      reason: string;
      provider_refund_reference: string | null;
      failure_code: string | null;
      created_at: Date;
      completed_at: Date | null;
    }>`
      insert into payment_refund(
        id,payment_id,amount_irr,reason,actor_principal_id,actor_service_code
      ) values(
        ${id},${payment.id},${payment.amount_irr},${reason},${actor.principalId},${actor.serviceCode}
      )
      returning amount_irr::text,state,reason,provider_refund_reference,failure_code,created_at,completed_at
    `.execute(tx)
  ).rows[0]!;
  await sql`
    update payment set state='refund_pending',version=version+1,updated_at=now()
    where id=${payment.id}
  `.execute(tx);
  await sql`
    update commerce_order set payment_status='refund_pending',version=version+1,updated_at=now()
    where id=${orderId}
  `.execute(tx);
  await audit(tx, actor, 'payment.refund.requested', 'Payment', payment.id, ['state'], reason);
  return refundView(payment.id, { id, ...row });
}

function refundView(
  paymentId: string,
  row: {
    id: string;
    amount_irr: string;
    state: Schemas['PaymentRefundAdmin']['state'];
    reason: string;
    provider_refund_reference: string | null;
    failure_code: string | null;
    created_at: Date;
    completed_at: Date | null;
  },
): Schemas['PaymentRefundAdmin'] {
  return {
    id: row.id,
    paymentId,
    amountIrr: String(row.amount_irr),
    state: row.state,
    reason: row.reason,
    providerRefundReference: row.provider_refund_reference,
    failureCode: row.failure_code,
    createdAt: row.created_at.toISOString(),
    completedAt: row.completed_at?.toISOString() ?? null,
  };
}

export async function applyRefundProviderEvent(
  tx: TransactionContext,
  input: {
    providerCode: string;
    externalEventId: string;
    refundId: string;
    providerRefundReference: string;
    outcome: 'succeeded' | 'failed';
    payloadHash: string;
    failureCode?: string | null;
  },
): Promise<Schemas['PaymentRefundAdmin']> {
  const inserted = await sql<{ id: string }>`
    insert into payment_refund_event(id,refund_id,provider_code,external_event_id,outcome,payload_hash)
    values(
      ${randomUUID()},${input.refundId},${input.providerCode},${input.externalEventId},
      ${input.outcome},${input.payloadHash}
    )
    on conflict(provider_code,external_event_id) do nothing
    returning id
  `.execute(tx);

  const refund = (
    await sql<{
      id: string;
      payment_id: string;
      amount_irr: string;
      state: Schemas['PaymentRefundAdmin']['state'];
      reason: string;
      provider_refund_reference: string | null;
      failure_code: string | null;
      created_at: Date;
      completed_at: Date | null;
    }>`
      select id,payment_id,amount_irr::text,state,reason,provider_refund_reference,
        failure_code,created_at,completed_at
      from payment_refund where id=${input.refundId} for update
    `.execute(tx)
  ).rows[0];
  if (!refund) throw new DomainError('ResourceNotFound');
  if (!inserted.rows.length || refund.state === 'succeeded')
    return refundView(refund.payment_id, refund);

  const payment = (
    await sql<{ order_id: string }>`
      select order_id from payment where id=${refund.payment_id} for update
    `.execute(tx)
  ).rows[0]!;
  const actor = serviceActor('payment-refund-provider.' + input.providerCode);

  if (input.outcome === 'failed') {
    await sql`
      update payment_refund set state='failed',provider_refund_reference=${input.providerRefundReference},
        failure_code=${input.failureCode ?? 'provider_failed'},completed_at=now()
      where id=${refund.id}
    `.execute(tx);
    await sql`
      update payment set state='captured',version=version+1,updated_at=now()
      where id=${refund.payment_id}
    `.execute(tx);
    await sql`
      update commerce_order set payment_status='paid',version=version+1,updated_at=now()
      where id=${payment.order_id}
    `.execute(tx);
    await audit(
      tx,
      actor,
      'payment.refund.failed',
      'Payment',
      refund.payment_id,
      ['state'],
      input.failureCode ?? null,
    );
    await createNotification(tx, {
      dedupeKey: 'refund-failed:' + input.providerCode + ':' + input.externalEventId,
      severity: 'error',
      title: 'بازپرداخت ناموفق',
      body:
        'بازپرداخت سفارش با خطای ' +
        (input.failureCode ?? 'provider_failed') +
        ' ناموفق شد و نیاز به اقدام اپراتور دارد.',
      audienceCapability: 'order.transition',
      resourceType: 'Order',
      resourceId: payment.order_id,
    });
    return (
      await sql<{
        id: string;
        amount_irr: string;
        state: Schemas['PaymentRefundAdmin']['state'];
        reason: string;
        provider_refund_reference: string | null;
        failure_code: string | null;
        created_at: Date;
        completed_at: Date | null;
      }>`select id,amount_irr::text,state,reason,provider_refund_reference,failure_code,created_at,completed_at
          from payment_refund where id=${refund.id}`.execute(tx)
    ).rows.map((row) => refundView(refund.payment_id, row))[0]!;
  }

  const order = (
    await sql<{ reservation_id: string; status: string }>`
      select reservation_id,status from commerce_order where id=${payment.order_id} for update
    `.execute(tx)
  ).rows[0]!;
  await restoreCommittedReservation(tx, order.reservation_id);
  await sql`
    update payment_refund set state='succeeded',provider_refund_reference=${input.providerRefundReference},
      failure_code=null,completed_at=now() where id=${refund.id}
  `.execute(tx);
  await sql`
    update payment set state='refunded',version=version+1,updated_at=now()
    where id=${refund.payment_id}
  `.execute(tx);
  await sql`
    update commerce_order
    set payment_status='refunded',status='cancelled',fulfillment_status='cancelled',
      version=version+1,updated_at=now()
    where id=${payment.order_id}
  `.execute(tx);
  if (order.status !== 'cancelled')
    await sql`
      insert into order_status_history(
        id,order_id,from_status,to_status,reason,actor_principal_id,actor_service_code
      ) values(
        ${randomUUID()},${payment.order_id},${order.status},'cancelled',
        'Refund succeeded',null,${actor.serviceCode}
      )
    `.execute(tx);
  await audit(
    tx,
    actor,
    'payment.refunded',
    'Payment',
    refund.payment_id,
    ['state'],
    refund.reason,
  );
  await appendEvent(tx, actor, 'payment.refunded.v1', 'Payment', refund.payment_id, '1', {
    paymentId: refund.payment_id,
    orderId: payment.order_id,
    refundId: refund.id,
    providerCode: input.providerCode,
  });
  return (
    await sql<{
      id: string;
      amount_irr: string;
      state: Schemas['PaymentRefundAdmin']['state'];
      reason: string;
      provider_refund_reference: string | null;
      failure_code: string | null;
      created_at: Date;
      completed_at: Date | null;
    }>`select id,amount_irr::text,state,reason,provider_refund_reference,failure_code,created_at,completed_at
        from payment_refund where id=${refund.id}`.execute(tx)
  ).rows.map((row) => refundView(refund.payment_id, row))[0]!;
}

export type PaymentListResult = {
  items: Schemas['PaymentAdmin'][];
  hasNextPage: boolean;
  nextPosition: CursorPosition | null;
};

export async function listPayments(
  tx: TransactionContext,
  query: Record<string, unknown>,
  position: CursorPosition | null,
): Promise<PaymentListResult> {
  const limit = typeof query['limit'] === 'number' ? Math.min(query['limit'], 100) : 25;
  const rows = (
    await sql<PaymentRow>`
      select p.id,p.version::text,p.order_id,o.order_number,p.amount_irr::text,
        p.state,p.created_at,p.updated_at
      from payment p
      join commerce_order o on o.id=p.order_id
      ${
        position
          ? sql`where (p.created_at,p.id)<(${new Date(position.sort)}::timestamptz,${position.id}::uuid)`
          : sql``
      }
      order by p.created_at desc,p.id desc
      limit ${limit + 1}
    `.execute(tx)
  ).rows;
  const hasNextPage = rows.length > limit;
  const visible = rows.slice(0, limit);
  const last = visible.at(-1);
  return {
    items: visible.map(paymentView),
    hasNextPage,
    nextPosition: hasNextPage && last ? { id: last.id, sort: last.created_at.toISOString() } : null,
  };
}

export async function getPayment(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['PaymentDetailAdmin']> {
  const row = (
    await sql<PaymentRow>`
      select p.id,p.version::text,p.order_id,o.order_number,p.amount_irr::text,
        p.state,p.created_at,p.updated_at
      from payment p
      join commerce_order o on o.id=p.order_id
      where p.id=${id}
    `.execute(tx)
  ).rows[0];
  if (!row) throw new DomainError('ResourceNotFound');

  const attempts = (
    await sql<{
      id: string;
      attempt_no: number;
      provider_code: string;
      state: Schemas['PaymentAttemptAdmin']['state'];
      provider_reference: string | null;
      failure_code: string | null;
      created_at: Date;
      completed_at: Date | null;
    }>`
      select id,attempt_no,provider_code,state,provider_reference,
        failure_code,created_at,completed_at
      from payment_attempt
      where payment_id=${id}
      order by attempt_no desc
    `.execute(tx)
  ).rows.map((attempt) => ({
    id: attempt.id,
    paymentId: id,
    attemptNo: attempt.attempt_no,
    providerCode: attempt.provider_code,
    state: attempt.state,
    providerReference: attempt.provider_reference,
    failureCode: attempt.failure_code,
    createdAt: attempt.created_at.toISOString(),
    completedAt: attempt.completed_at?.toISOString() ?? null,
  }));
  const refunds = (
    await sql<{
      id: string;
      amount_irr: string;
      state: Schemas['PaymentRefundAdmin']['state'];
      reason: string;
      provider_refund_reference: string | null;
      failure_code: string | null;
      created_at: Date;
      completed_at: Date | null;
    }>`
      select id,amount_irr::text,state,reason,provider_refund_reference,failure_code,
        created_at,completed_at
      from payment_refund where payment_id=${id}
      order by created_at desc,id desc
    `.execute(tx)
  ).rows.map((refund) => refundView(id, refund));
  return { ...paymentView(row), attempts, refunds };
}
