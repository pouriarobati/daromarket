import { sql } from 'kysely';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../foundation/transaction.js';
import { readTransaction, writeTransaction } from '../foundation/transaction.js';
import type { BackendConfig } from '../config/environment.js';
import type { SecurityConfig } from '../config/security.js';
import { DomainError } from '../foundation/domain-error.js';
import { getCheckoutOrderResult } from '../modules/checkout/application.js';
import { applyProviderEvent, createAttempt } from '../modules/payment/application.js';
import {
  assertZibalTrackId,
  ZibalPaymentProvider,
  ZibalProviderError,
} from '../modules/payment/zibal.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const requestKey = /^[\x21-\x7e]{8,200}$/;
type PaymentReference = { provider_reference: string | null; state: string };
type CallbackState = { amount_irr: string; payment_state: string };
function enabled(config: BackendConfig): ZibalPaymentProvider {
  const zibal = config.zibal;
  if (!zibal?.enabled || !zibal.merchant || !zibal.callbackUrl)
    throw new DomainError('ServiceUnavailable');
  return new ZibalPaymentProvider({ merchant: zibal.merchant, timeoutMs: zibal.timeoutMs });
}
export async function startZibalCheckout(
  db: Database,
  config: BackendConfig,
  security: SecurityConfig,
  input: { checkoutId: string; cookie: string; idempotencyKey: string },
): Promise<{ redirectUrl: string; providerCode: 'zibal' }> {
  const provider = enabled(config);
  if (!uuid.test(input.checkoutId) || !requestKey.test(input.idempotencyKey))
    throw new DomainError('ValidationError');
  const order = await readTransaction(db, (tx) =>
    getCheckoutOrderResult(tx, security.key, input.cookie, security.publicOrigin, input.checkoutId),
  );
  if (order.paymentStatus === 'paid' || order.paymentStatus === 'refunded')
    throw new DomainError('Conflict');
  const attempt = await writeTransaction(db, (tx) =>
    createAttempt(tx, order.id, 'zibal', input.idempotencyKey),
  );
  if (attempt.providerReference) {
    if (attempt.state !== 'redirect_pending') throw new DomainError('Conflict');
    return { redirectUrl: provider.redirectUrl(attempt.providerReference), providerCode: 'zibal' };
  }
  if (attempt.state !== 'created') throw new DomainError('Conflict');
  const callback = new URL(config.zibal.callbackUrl!);
  callback.searchParams.set('checkoutId', input.checkoutId);
  callback.searchParams.set('paymentAttempt', attempt.id);
  let started;
  try {
    started = await provider.start({
      attemptId: attempt.id,
      orderId: order.id,
      amountIrr: order.totalIrr,
      callbackUrl: callback.toString(),
    });
  } catch (error) {
    if (error instanceof ZibalProviderError) throw new DomainError('ServiceUnavailable');
    throw error;
  }
  const finalRef = await writeTransaction(db, async (tx) => {
    const current = (
      await sql<PaymentReference>`
    select provider_reference,state from payment_attempt where id=${attempt.id} for update
  `.execute(tx)
    ).rows[0];
    if (!current) throw new DomainError('ResourceNotFound');
    if (current.provider_reference) {
      if (current.state !== 'redirect_pending') throw new DomainError('Conflict');
      return current.provider_reference;
    }
    if (current.state !== 'created') throw new DomainError('Conflict');
    await sql`
    update payment_attempt set state='redirect_pending',provider_reference=${started.providerReference}
    where id=${attempt.id} and provider_code='zibal' and state='created'
  `.execute(tx);
    return started.providerReference;
  });
  return { redirectUrl: provider.redirectUrl(finalRef), providerCode: 'zibal' };
}
export async function reconcileZibalReturn(
  db: Database,
  config: BackendConfig,
  input: { checkoutId: string; attemptId: string; trackId: string },
): Promise<'paid' | 'pending'> {
  const provider = enabled(config);
  if (!uuid.test(input.checkoutId) || !uuid.test(input.attemptId))
    throw new DomainError('ResourceNotFound');
  const trackId = assertZibalTrackId(input.trackId);
  const found = await readTransaction(
    db,
    async (tx) =>
      (
        await sql<CallbackState>`
    select p.amount_irr::text,p.state as payment_state
    from payment_attempt a
    join payment p on p.id=a.payment_id
    join checkout_attempt c on c.order_id=p.order_id
    where a.id=${input.attemptId} and a.provider_code='zibal'
      and a.provider_reference=${trackId} and c.id=${input.checkoutId}
      and a.state in ('redirect_pending','captured')
  `.execute(tx)
      ).rows[0],
  );
  if (!found) throw new DomainError('ResourceNotFound');
  if (found.payment_state === 'captured' || found.payment_state === 'refunded') return 'paid';
  let event;
  try {
    event = await provider.verifyPayment({ trackId, expectedAmountIrr: found.amount_irr });
  } catch (error) {
    if (error instanceof ZibalProviderError) return 'pending';
    throw error;
  }
  await writeTransaction(db, (tx) =>
    applyProviderEvent(tx, {
      ...event,
      providerCode: 'zibal',
      attemptId: input.attemptId,
    }),
  );
  return 'paid';
}
export function registerZibalPaymentRoutes(
  instance: FastifyInstance,
  db: Database,
  config: BackendConfig,
  security: SecurityConfig,
): void {
  instance.post<{ Params: { id: string } }>(
    '/api/v1/storefront/checkout/:id/zibal',
    async (request, reply) => {
      if (request.headers.origin !== security.publicOrigin)
        throw new DomainError('PermissionDenied');
      const key = request.headers['idempotency-key'];
      if (typeof key !== 'string') throw new DomainError('ValidationError');
      if (
        request.body &&
        (typeof request.body !== 'object' ||
          Array.isArray(request.body) ||
          Object.keys(request.body).length)
      )
        throw new DomainError('ValidationError');
      const result = await startZibalCheckout(db, config, security, {
        checkoutId: request.params.id,
        cookie: request.headers.cookie ?? '',
        idempotencyKey: key,
      });
      return reply.header('Cache-Control', 'no-store').send(result);
    },
  );
  instance.get<{ Querystring: { checkoutId?: string; paymentAttempt?: string; trackId?: string } }>(
    '/api/v1/payments/zibal/callback',
    async (request, reply) => {
      const query = request.query;
      if (!query.checkoutId || !query.paymentAttempt || !query.trackId)
        throw new DomainError('ValidationError');
      let state: 'paid' | 'pending' = 'pending';
      try {
        state = await reconcileZibalReturn(db, config, {
          checkoutId: query.checkoutId,
          attemptId: query.paymentAttempt,
          trackId: query.trackId,
        });
      } catch (error) {
        if (
          error instanceof DomainError &&
          ['ResourceNotFound', 'ServiceUnavailable'].includes(error.code)
        )
          throw error;
        // Untrusted return values never authorize capture or failure.
      }
      const redirect = new URL(
        '/checkout/' + encodeURIComponent(query.checkoutId),
        security.publicOrigin,
      );
      redirect.searchParams.set('payment', state);
      return reply
        .status(303)
        .header('Cache-Control', 'no-store')
        .header('Location', redirect.toString())
        .send();
    },
  );
}
