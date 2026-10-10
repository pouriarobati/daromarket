import { sql } from 'kysely';
import type { FastifyInstance } from 'fastify';
import type { BackendConfig } from '../../config/environment.js';
import type { SecurityConfig } from '../../config/security.js';
import { DomainError } from '../../foundation/domain-error.js';
import { readTransaction, writeTransaction, type Database } from '../../foundation/transaction.js';
import * as checkout from '../checkout/application.js';
import { applyProviderEvent, createAttempt } from './application.js';
import { ZibalGateway, ZibalPaymentError } from './zibal.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REF = /^[1-9][0-9]{0,15}$/;
const IDEMPOTENCY = /^[a-zA-Z0-9_-]{16,100}$/;
export function zibalEnabled(
  config: BackendConfig,
  security: SecurityConfig,
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return (
    config.environment === 'production' &&
    env.DARO_ZIBAL_ENABLED === 'true' &&
    env.DARO_ZIBAL_REAL_PAYMENTS_ACKNOWLEDGED === 'true' &&
    typeof env.DARO_ZIBAL_MERCHANT === 'string' &&
    /^[A-Za-z0-9_-]{3,128}$/.test(env.DARO_ZIBAL_MERCHANT) &&
    new URL(security.publicOrigin).protocol === 'https:'
  );
}
export function registerZibalPaymentRoutes(
  instance: FastifyInstance,
  db: Database,
  config: BackendConfig,
  security: SecurityConfig,
) {
  if (!zibalEnabled(config, security)) return;
  const gateway = new ZibalGateway({ merchant: process.env.DARO_ZIBAL_MERCHANT! });
  instance.post<{ Params: { checkoutId: string } }>(
    '/api/v1/payments/zibal/:checkoutId/start',
    async (request, reply) => {
      const checkoutId = request.params.checkoutId;
      const key = request.headers['idempotency-key'];
      if (request.headers.origin !== security.publicOrigin)
        throw new DomainError('PermissionDenied');
      if (!UUID.test(checkoutId) || typeof key !== 'string' || !IDEMPOTENCY.test(key))
        throw new DomainError('ValidationError');
      const owner = await readTransaction(db, (tx) =>
        checkout.getCheckoutOrderResult(
          tx,
          security.key,
          request.headers.cookie ?? '',
          security.publicOrigin,
          checkoutId,
        ),
      );
      const reserved = await writeTransaction(db, async (tx) => {
        // Serialize all new payment starts for this order, including different idempotency keys.
        await sql`select id from commerce_order where id=${owner.id} for update`.execute(tx);
        const other = (
          await sql<{ idempotency_key: string }>`
          select a.idempotency_key from payment_attempt a join payment p on p.id=a.payment_id
          where p.order_id=${owner.id} and a.provider_code='zibal'
          and a.state in ('created','redirect_pending','authorized')
          order by a.created_at desc limit 1 for update of a
        `.execute(tx)
        ).rows[0];
        if (other && other.idempotency_key !== key)
          throw new DomainError('Conflict', { reasonCode: 'PaymentAttemptInProgress' });
        const attempt = await createAttempt(tx, owner.id, 'zibal', key);
        const claimed =
          (
            await sql<{ id: string }>`
          update payment_attempt set state='redirect_pending'
          where id=${attempt.id} and state='created' returning id
        `.execute(tx)
          ).rows.length === 1;
        return { attemptId: attempt.id, previousReference: attempt.providerReference, claimed };
      });
      if (!reserved.claimed) {
        if (!reserved.previousReference)
          throw new DomainError('Conflict', { reasonCode: 'ProviderRequestPending' });
        return reply.send({
          redirectUrl: 'https://gateway.zibal.ir/start/' + reserved.previousReference,
          attemptId: reserved.attemptId,
        });
      }
      const result = await gateway.request({
        amountIrr: owner.totalIrr,
        orderId: owner.id,
        callbackUrl: security.publicOrigin + '/api/payment/zibal/callback',
      });
      await writeTransaction(db, async (tx) => {
        const changed = (
          await sql<{ id: string }>`
          update payment_attempt set provider_reference=${result.providerReference}
          where id=${reserved.attemptId} and provider_code='zibal'
            and state='redirect_pending' and provider_reference is null
          returning id
        `.execute(tx)
        ).rows;
        if (changed.length !== 1)
          throw new DomainError('Conflict', { reasonCode: 'PaymentAttemptChanged' });
      });
      return reply.send({ redirectUrl: result.redirectUrl, attemptId: reserved.attemptId });
    },
  );
  instance.get<{ Querystring: { trackId?: string; success?: string; status?: string } }>(
    '/api/v1/payments/zibal/callback',
    async (request, reply) => {
      const ref = request.query.trackId;
      if (!ref || !REF.test(ref) || !Number.isSafeInteger(Number(ref)))
        throw new DomainError('ValidationError');
      // Provider callback query values (success/status) are untrusted. Verify server-to-server.
      const matched = await readTransaction(db, async (tx) => {
        const row = (
          await sql<{
            id: string;
            amount_irr: string;
            state: string;
            attempt_state: string;
            checkout_id: string | null;
          }>`
          select a.id,p.amount_irr::text,p.state,a.state attempt_state,
            (select c.id from checkout_attempt c where c.order_id=p.order_id
             order by c.created_at desc limit 1) checkout_id
          from payment_attempt a join payment p on p.id=a.payment_id
          where a.provider_code='zibal' and a.provider_reference=${ref}
        `.execute(tx)
        ).rows[0];
        if (!row) throw new DomainError('ResourceNotFound');
        return row;
      });
      if (!matched.checkout_id) throw new DomainError('ResourceNotFound');
      if (matched.state === 'captured' || matched.state === 'refunded')
        return reply.send({
          result: matched.attempt_state === 'captured' ? 'success' : 'pending',
          checkoutId: matched.checkout_id,
        });
      try {
        const verified = await gateway.verify({
          providerReference: ref,
          expectedAmountIrr: matched.amount_irr,
        });
        const payment = await writeTransaction(db, (tx) =>
          applyProviderEvent(tx, {
            providerCode: 'zibal',
            attemptId: matched.id,
            providerReference: ref,
            externalEventId: verified.providerEventId,
            payloadHash: verified.payloadHash,
            outcome: 'captured',
          }),
        );
        return reply.send({
          result:
            payment.state === 'captured' || payment.state === 'refunded' ? 'success' : 'pending',
          checkoutId: matched.checkout_id,
        });
      } catch (error) {
        if (!(error instanceof ZibalPaymentError)) throw error;
        // Failed/ambiguous verification must not directly mark an Order failed or paid.
        return reply.send({ result: 'pending', checkoutId: matched.checkout_id });
      }
    },
  );
}
