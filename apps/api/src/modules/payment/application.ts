import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError } from '../../foundation/domain-error.js';
import { appendEvent, audit, type Schemas } from '../../foundation/records.js';
import { serviceActor, type TransactionContext } from '../../foundation/transaction.js';
import { commitHeldReservation } from '../inventory/reservations.js';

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

  await commitHeldReservation(tx, order.reservation_id);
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
      status=case when status='pending' then 'confirmed' else status end,
      version=version+1,updated_at=now()
    where id=${payment.order_id}
  `.execute(tx);

  if (order.status === 'pending')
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
  await appendEvent(tx, actor, 'payment.captured.v1', 'Payment', payment.id, '1', {
    paymentId: payment.id,
    orderId: payment.order_id,
    attemptId: input.attemptId,
    providerCode: input.providerCode,
  });
  return getPayment(tx, payment.id);
}

export async function listPayments(
  tx: TransactionContext,
  query: Record<string, unknown>,
): Promise<Schemas['PaymentAdminPage']> {
  const limit = typeof query['limit'] === 'number' ? Math.min(query['limit'], 100) : 50;
  const rows = (
    await sql<PaymentRow>`
      select p.id,p.version::text,p.order_id,o.order_number,p.amount_irr::text,
        p.state,p.created_at,p.updated_at
      from payment p
      join commerce_order o on o.id=p.order_id
      order by p.created_at desc,p.id desc
      limit ${limit}
    `.execute(tx)
  ).rows;
  return { items: rows.map(paymentView) };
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
  return { ...paymentView(row), attempts };
}
