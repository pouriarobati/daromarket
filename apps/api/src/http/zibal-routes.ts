import { createHmac, timingSafeEqual } from 'node:crypto';
import { sql } from 'kysely';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../foundation/transaction.js';
import { readTransaction, writeTransaction } from '../foundation/transaction.js';
import { DomainError } from '../foundation/domain-error.js';
import type { SecurityConfig } from '../config/security.js';
import type { BackendConfig } from '../config/environment.js';
import { createAttempt, applyProviderEvent } from '../modules/payment/application.js';
import * as checkout from '../modules/checkout/application.js';
import { ZibalPaymentProvider, zibalTrackId } from '../modules/payment/zibal.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^[0-9a-f]{64}$/;

export function signedZibalCallbackToken(key: Buffer, attemptId: string): string {
  if (!UUID.test(attemptId)) throw new Error('InvalidPaymentAttemptId');
  return createHmac('sha256', key)
    .update('zibal-callback-v1:' + attemptId)
    .digest('hex');
}
export function validateZibalCallbackToken(key: Buffer, attemptId: string, token: string): boolean {
  if (!UUID.test(attemptId) || !TOKEN.test(token)) return false;
  return timingSafeEqual(
    Buffer.from(signedZibalCallbackToken(key, attemptId), 'hex'),
    Buffer.from(token, 'hex'),
  );
}
function paymentProvider(config: BackendConfig) {
  if (!config.zibal.enabled || !config.zibal.merchant)
    throw new DomainError('ServiceUnavailable', { reasonCode: 'ZibalDisabled' });
  return new ZibalPaymentProvider(config.zibal.merchant, fetch, config.zibal.timeoutMs);
}
function baseOrderUrl(security: SecurityConfig, checkoutId: string, status: string): string {
  const url = new URL('/checkout/' + encodeURIComponent(checkoutId), security.publicOrigin);
  url.searchParams.set('payment', status);
  return url.toString();
}

export function registerZibalRoutes(
  instance: FastifyInstance,
  db: Database,
  config: BackendConfig,
  security: SecurityConfig,
) {
  instance.get('/api/v1/storefront/payments/zibal/availability', async () => {
    return { enabled: config.zibal.enabled && Boolean(config.zibal.merchant) };
  });
  instance.post<{ Body: { checkoutId?: unknown } }>(
    '/api/v1/storefront/payments/zibal/start',
    async (request, reply) => {
      const body = request.body;
      const checkoutId = body?.checkoutId;
      if (typeof checkoutId !== 'string' || !UUID.test(checkoutId))
        throw new DomainError('ValidationError');
      if (request.headers.origin !== security.publicOrigin)
        throw new DomainError('PermissionDenied');
      if (new URL(security.publicOrigin).protocol !== 'https:')
        throw new DomainError('ServiceUnavailable', { reasonCode: 'ZibalHttpsCallbackRequired' });
      const cookie = request.headers.cookie ?? '';
      const owner = await readTransaction(db, (tx) =>
        checkout.getCheckoutOrderResult(
          tx,
          security.key,
          cookie,
          security.publicOrigin,
          checkoutId,
        ),
      );
      if (owner.paymentStatus !== 'unpaid' && owner.paymentStatus !== 'failed')
        throw new DomainError('Conflict', { reasonCode: 'PaymentAlreadyCompleted' });
      const gateway = paymentProvider(config);
      const claimed = await writeTransaction(db, async (tx) => {
        const alive = (
          await sql<{ state: string; expires_at: Date }>`
      SELECT r.state,r.expires_at FROM commerce_order o
      JOIN inventory_reservation r ON r.id=o.reservation_id
      WHERE o.id=${owner.id} FOR UPDATE OF o,r
    `.execute(tx)
        ).rows[0];
        if (!alive || alive.state !== 'held' || alive.expires_at.getTime() <= Date.now())
          throw new DomainError('Conflict', { reasonCode: 'ReservationExpired' });
        const attempt = await createAttempt(tx, owner.id, 'zibal', 'zibal-order-' + owner.id);
        const info = (
          await sql<{ state: string; provider_reference: string | null; amount_irr: string }>`
      SELECT a.state,a.provider_reference,p.amount_irr::text FROM payment_attempt a
      JOIN payment p ON p.id=a.payment_id
      WHERE a.id=${attempt.id} FOR UPDATE OF a,p
    `.execute(tx)
        ).rows[0];
        if (!info || info.amount_irr !== owner.totalIrr)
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
      WHERE id=${attempt.id} AND state='created' RETURNING id
    `.execute(tx);
        if (changed.rows.length !== 1) throw new DomainError('RequestInProgress');
        return {
          status: 'initiate' as const,
          attemptId: attempt.id,
          amount: info.amount_irr,
          reference: null,
        };
      });
      if (claimed.status === 'reuse') {
        const result = {
          providerCode: 'zibal',
          redirectUrl: 'https://gateway.zibal.ir/start/' + claimed.reference,
        };
        return reply.status(200).header('Cache-Control', 'no-store').send(result);
      }
      const signed = signedZibalCallbackToken(security.key, claimed.attemptId);
      const callback = new URL('/api/payments/zibal/callback', security.publicOrigin);
      callback.searchParams.set('attemptId', claimed.attemptId);
      callback.searchParams.set('token', signed);
      let payment;
      try {
        payment = await gateway.start({
          attemptId: claimed.attemptId,
          orderId: owner.id,
          amountIrr: claimed.amount,
          callbackUrl: callback.toString(),
        });
      } catch {
        // Request delivery may have succeeded remotely despite a timeout.
        // Leave the attempt in 'requesting' for reconciliation rather than retrying
        // an uncertain external financial operation under a fresh transaction.
        throw new DomainError('ServiceUnavailable', {
          reasonCode: 'ZibalRequestRequiresReconciliation',
        });
      }
      await writeTransaction(db, async (tx) => {
        const saved = await sql<{ id: string }>`
      UPDATE payment_attempt SET state='redirect_pending',
        provider_reference=${payment.providerReference}
      WHERE id=${claimed.attemptId} AND state='requesting' AND provider_code='zibal'
      RETURNING id
    `.execute(tx);
        if (saved.rows.length !== 1) throw new Error('ZibalProviderReferenceNotPersisted');
      });
      return reply
        .status(200)
        .header('Cache-Control', 'no-store')
        .send({ providerCode: 'zibal', redirectUrl: payment.redirectUrl });
    },
  );

  instance.get<{ Querystring: Record<string, unknown> }>(
    '/api/v1/storefront/payments/zibal/callback',
    async (request, reply) => {
      const q = request.query;
      if (
        typeof q['attemptId'] !== 'string' ||
        typeof q['token'] !== 'string' ||
        !validateZibalCallbackToken(security.key, q['attemptId'], q['token'])
      )
        throw new DomainError('ResourceNotFound');
      const attemptId = q['attemptId'];
      const row = await readTransaction(
        db,
        async (tx) =>
          (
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
          ).rows[0],
      );
      if (!row || !row.provider_reference || !row.checkout_id)
        throw new DomainError('ResourceNotFound');
      if (typeof q['trackId'] !== 'string' || zibalTrackId(q['trackId']) !== row.provider_reference)
        throw new DomainError('ValidationError');
      if (row.state === 'captured')
        return reply.redirect(baseOrderUrl(security, row.checkout_id, 'verified'), 303);
      if (row.state !== 'redirect_pending')
        return reply.redirect(baseOrderUrl(security, row.checkout_id, 'review'), 303);
      let result;
      try {
        result = await paymentProvider(config).verifyTrackId(
          row.provider_reference,
          row.amount_irr,
        );
      } catch {
        // Callback success flags are untrusted. Unknown/mismatched provider verification
        // must never capture the payment or finalize the order.
        return reply.redirect(baseOrderUrl(security, row.checkout_id, 'review'), 303);
      }
      if (result.outcome !== 'captured')
        return reply.redirect(baseOrderUrl(security, row.checkout_id, 'pending'), 303);
      await writeTransaction(db, (tx) =>
        applyProviderEvent(tx, {
          providerCode: 'zibal',
          externalEventId: result.eventId,
          attemptId,
          providerReference: row.provider_reference!,
          outcome: 'captured',
          payloadHash: result.payloadHash,
        }),
      );
      return reply.redirect(baseOrderUrl(security, row.checkout_id, 'verified'), 303);
    },
  );
}
