import { sql } from 'kysely';
import { DomainError } from '../../foundation/domain-error.js';
import type { TransactionContext } from '../../foundation/transaction.js';
import { createAttempt } from './application.js';
import { zibalTrackId } from './zibal.js';

export async function claimZibalStart(
  tx: TransactionContext,
  orderId: string,
  expectedAmountIrr: string,
) {
  const alive = (
    await sql<{ state: string; expires_at: Date }>`
    SELECT r.state,r.expires_at FROM commerce_order o
    JOIN inventory_reservation r ON r.id=o.reservation_id
    WHERE o.id=${orderId} FOR UPDATE OF o,r
  `.execute(tx)
  ).rows[0];
  if (!alive || alive.state !== 'held' || alive.expires_at.getTime() <= Date.now())
    throw new DomainError('Conflict', { reasonCode: 'ReservationExpired' });
  const attempt = await createAttempt(tx, orderId, 'zibal', 'zibal-order-' + orderId);
  const info = (
    await sql<{
      state: string;
      provider_reference: string | null;
      amount_irr: string;
    }>`
    SELECT a.state,a.provider_reference,p.amount_irr::text
    FROM payment_attempt a
    JOIN payment p ON p.id=a.payment_id
    WHERE a.id=${attempt.id} FOR UPDATE OF a,p
  `.execute(tx)
  ).rows[0];
  if (!info || info.amount_irr !== expectedAmountIrr)
    throw new Error('PaymentAttemptAmountInvariant');
  if (info.state === 'redirect_pending' && info.provider_reference)
    return {
      status: 'reuse' as const,
      attemptId: attempt.id,
      amount: info.amount_irr,
      reference: zibalTrackId(info.provider_reference),
    };
  if (info.state !== 'created')
    throw new DomainError('RequestInProgress', {
      reasonCode: 'ZibalPaymentReconciliationRequired',
    });
  const changed = await sql<{ id: string }>`
    UPDATE payment_attempt SET state='requesting'
    WHERE id=${attempt.id} AND state='created'
    RETURNING id
  `.execute(tx);
  if (changed.rows.length !== 1) throw new DomainError('RequestInProgress');
  return {
    status: 'initiate' as const,
    attemptId: attempt.id,
    amount: info.amount_irr,
    reference: null,
  };
}
export async function saveZibalReference(
  tx: TransactionContext,
  attemptId: string,
  providerReference: string,
) {
  zibalTrackId(providerReference);
  const saved = await sql<{ id: string }>`
    UPDATE payment_attempt SET state='redirect_pending',
      provider_reference=${providerReference}
    WHERE id=${attemptId} AND state='requesting' AND provider_code='zibal'
    RETURNING id
  `.execute(tx);
  if (saved.rows.length !== 1) throw new Error('ZibalProviderReferenceNotPersisted');
}
export async function getZibalAttempt(tx: TransactionContext, attemptId: string) {
  return (
    await sql<{
      provider_reference: string | null;
      state: string;
      amount_irr: string;
      checkout_id: string;
    }>`
    SELECT a.provider_reference,a.state,p.amount_irr::text,
      c.checkout_attempt_id checkout_id
    FROM payment_attempt a
    JOIN payment p ON p.id=a.payment_id
    JOIN commerce_order c ON c.id=p.order_id
    WHERE a.id=${attemptId} AND a.provider_code='zibal'
  `.execute(tx)
  ).rows[0];
}
