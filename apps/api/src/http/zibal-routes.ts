import { createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../foundation/transaction.js';
import { readTransaction, writeTransaction } from '../foundation/transaction.js';
import { DomainError } from '../foundation/domain-error.js';
import type { SecurityConfig } from '../config/security.js';
import type { BackendConfig } from '../config/environment.js';
import { applyProviderEvent } from '../modules/payment/application.js';
import {
  claimZibalStart,
  saveZibalReference,
  getZibalAttempt,
} from '../modules/payment/zibal-application.js';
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
      const claimed = await writeTransaction(db, (tx) =>
        claimZibalStart(tx, owner.id, owner.totalIrr),
      );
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
      await writeTransaction(db, (tx) =>
        saveZibalReference(tx, claimed.attemptId, payment.providerReference),
      );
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
      const row = await readTransaction(db, (tx) => getZibalAttempt(tx, attemptId));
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
