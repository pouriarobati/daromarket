import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import type { BackendConfig } from '../../config/environment.js';
import type { SecurityConfig } from '../../config/security.js';
import { DomainError } from '../../foundation/domain-error.js';
import { readTransaction, writeTransaction, type Database } from '../../foundation/transaction.js';
import { getCheckoutOrderResult } from '../checkout/application.js';
import { applyProviderEvent, createAttempt } from './application.js';
import { ZibalGateway } from './zibal.js';
import { isLocalPaymentEnabled } from './local-payment-simulator.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const trackId = /^[1-9][0-9]{0,15}$/;
const provider = 'zibal';

export type ZibalInitClaim =
  | { kind: 'ready'; attemptId: string; reference: string }
  | { kind: 'claimed'; attemptId: string }
  | { kind: 'pending' };

export function isValidGatewayTrackId(value: unknown): value is string {
  return typeof value === 'string' && trackId.test(value) && Number.isSafeInteger(Number(value));
}

export function registerZibalPaymentRoutes(
  app: FastifyInstance,
  db: Database,
  config: BackendConfig,
  security: SecurityConfig,
): void {
  const enabled = config.zibal.enabled;
  app.get('/api/v1/storefront/payment-methods', () => ({
    methods: [
      ...(enabled ? [{ code: 'zibal', label: 'پرداخت اینترنتی زیبال' }] : []),
      ...(config.digipay.enabled
        ? [{ code: 'digipay_installments', label: 'دیجی‌پی (اعتباری و اقساطی)' }]
        : []),
    ],
    localSimulatorEnabled: isLocalPaymentEnabled(config, security),
  }));
  if (!enabled) return;
  if (!config.zibal.merchant) throw new Error('Zibal enabled without merchant');
  const gateway = new ZibalGateway({
    merchant: config.zibal.merchant,
    timeoutMs: config.zibal.timeoutMs,
  });
  app.post<{ Params: { checkoutId: string } }>(
    '/api/v1/payments/zibal/:checkoutId/start',
    async (request, reply) => {
      if (request.headers.origin !== security.publicOrigin)
        throw new DomainError('PermissionDenied');
      const key = request.headers['idempotency-key'];
      if (typeof key !== 'string' || !/^[a-zA-Z0-9_-]{8,160}$/.test(key))
        throw new DomainError('ValidationError');
      const { checkoutId } = request.params;
      if (!uuid.test(checkoutId)) throw new DomainError('ResourceNotFound');
      const owned = await readTransaction(db, (tx) =>
        getCheckoutOrderResult(
          tx,
          security.key,
          request.headers.cookie ?? '',
          security.publicOrigin,
          checkoutId,
        ),
      );
      if (owned.paymentStatus === 'paid' || owned.paymentStatus === 'refunded')
        throw new DomainError('Conflict');

      const claim = await writeTransaction(db, async (tx) => {
        const attempt = await createAttempt(tx, owned.id, provider, 'zibal-payment-start-' + key);
        const reference = attempt.providerReference;
        if (attempt.state === 'redirect_pending' && reference && isValidGatewayTrackId(reference))
          return { kind: 'ready' as const, attemptId: attempt.id, reference };
        if (attempt.state !== 'created') return { kind: 'pending' as const };
        const updated = await sql<{
          id: string;
        }>`update payment_attempt set state='redirect_pending'
          where id=${attempt.id} and state='created' and provider_reference is null
          returning id`.execute(tx);
        if (!updated.rows.length) return { kind: 'pending' as const };
        return { kind: 'claimed' as const, attemptId: attempt.id };
      });
      if (claim.kind === 'pending')
        return reply.status(409).send({
          code: 'PaymentInitiationPending',
          message: 'An existing gateway request requires reconciliation; do not start twice.',
        });
      if (claim.kind === 'ready')
        return reply.send({
          redirectUrl: 'https://gateway.zibal.ir/start/' + claim.reference,
        });
      const callbackUrl = security.publicOrigin + '/api/payments/zibal/callback/';
      // PSP request deliberately runs outside the DB transaction.
      // If response/network persistence is inconclusive, the claimed attempt
      // remains pending. Never automatically issue a second request.
      const response = await gateway.request({
        amountIrr: owned.totalIrr,
        callbackUrl,
        orderId: owned.id,
      });
      await writeTransaction(db, async (tx) => {
        const updated = await sql<{
          id: string;
        }>`update payment_attempt set provider_reference=${response.providerReference}
          where id=${claim.attemptId} and provider_code=${provider}
            and state='redirect_pending' and provider_reference is null
          returning id`.execute(tx);
        if (updated.rows.length !== 1) throw new DomainError('Conflict');
      });
      return reply.send({ redirectUrl: response.redirectUrl });
    },
  );
  app.get<{ Querystring: { trackId?: string; success?: string } }>(
    '/api/v1/payments/zibal/callback',
    async (request, reply) => {
      // Callback success, amount and orderId from the browser are UNTRUSTED.
      const supplied = request.query.trackId;
      if (!isValidGatewayTrackId(supplied)) throw new DomainError('ResourceNotFound');
      const source = await readTransaction(db, async (tx) => {
        const rows = await sql<{
          attempt_id: string;
          checkout_id: string | null;
          state: string;
          amount_irr: string;
          order_amount_irr: string;
          provider_reference: string;
        }>`select pa.id attempt_id,ca.id checkout_id,p.state,
            p.amount_irr::text,o.total_irr::text order_amount_irr,pa.provider_reference
          from payment_attempt pa
          join payment p on p.id=pa.payment_id
          join commerce_order o on o.id=p.order_id
          left join checkout_attempt ca on ca.order_id=o.id
          where pa.provider_code=${provider} and pa.provider_reference=${supplied}
          limit 1`.execute(tx);
        return rows.rows[0] ?? null;
      });
      if (!source || !source.checkout_id) throw new DomainError('ResourceNotFound');
      if (source.state === 'captured')
        return reply.send({
          checkoutId: source.checkout_id,
          status: 'paid',
        });
      if (source.amount_irr !== source.order_amount_irr)
        return reply.send({ checkoutId: source.checkout_id, status: 'pending_reconciliation' });
      try {
        const verified = await gateway.verify({
          providerReference: source.provider_reference,
          expectedAmountIrr: source.amount_irr,
        });
        const detail = await writeTransaction(db, (tx) =>
          applyProviderEvent(tx, {
            providerCode: provider,
            externalEventId: verified.providerEventId,
            attemptId: source.attempt_id,
            providerReference: verified.providerReference,
            outcome: verified.outcome,
            payloadHash: verified.payloadHash,
          }),
        );
        return reply.send({
          checkoutId: source.checkout_id,
          status: detail.state === 'captured' ? 'paid' : 'pending_reconciliation',
        });
      } catch {
        // Unknown PSP outcomes always remain pending: never infer capture or failure
        // from the browser callback flags or a transient network exception.
        return reply.send({
          checkoutId: source.checkout_id,
          status: 'pending_reconciliation',
        });
      }
    },
  );
}
