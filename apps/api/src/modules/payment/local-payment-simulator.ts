import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import type { BackendConfig } from '../../config/environment.js';
import type { SecurityConfig } from '../../config/security.js';
import { DomainError } from '../../foundation/domain-error.js';
import { readTransaction, writeTransaction, type Database } from '../../foundation/transaction.js';
import { getCheckoutOrderResult } from '../checkout/application.js';
import { applyProviderEvent, createAttempt } from './application.js';

export const localPaymentScenarios = [
  'success',
  'failed',
  'cancelled',
  'duplicate_callback',
  'verify_timeout',
  'verify_error',
  'amount_mismatch',
] as const;
export type LocalPaymentScenario = (typeof localPaymentScenarios)[number];
const provider = 'local-simulator';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isLocalPaymentEnabled(config: BackendConfig, security: SecurityConfig): boolean {
  try {
    return (
      config.environment === 'development' &&
      config.host === '127.0.0.1' &&
      config.trustedProxies.length === 0 &&
      ['localhost', '127.0.0.1'].includes(new URL(config.database.url).hostname) &&
      new URL(config.database.url).pathname === '/daromarket' &&
      ['localhost', '127.0.0.1'].includes(new URL(security.publicOrigin).hostname) &&
      ['localhost', '127.0.0.1'].includes(new URL(security.adminOrigin).hostname)
    );
  } catch {
    return false;
  }
}
export function parseLocalScenario(value: unknown): LocalPaymentScenario {
  if (typeof value !== 'string' || !localPaymentScenarios.includes(value as LocalPaymentScenario))
    throw new DomainError('ValidationError');
  return value as LocalPaymentScenario;
}
function checkOrigin(origin: string | undefined, ip: string, security: SecurityConfig) {
  if (origin !== security.publicOrigin || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip))
    throw new DomainError('PermissionDenied');
}
function assertUuid(value: unknown) {
  if (typeof value !== 'string' || !uuid.test(value)) throw new DomainError('ResourceNotFound');
}
/**
 * Simulator mounts ONLY on loopback development. Every mutation verifies the
 * authenticated checkout recovery token. No amount or final outcome is trusted
 * from the callback request; the scenario is stored with a DB payment attempt.
 */
export function registerLocalPaymentSimulator(
  app: FastifyInstance,
  db: Database,
  config: BackendConfig,
  security: SecurityConfig,
): void {
  if (!isLocalPaymentEnabled(config, security)) return;
  app.post<{ Params: { checkoutId: string }; Body: { scenario: LocalPaymentScenario } }>(
    '/api/v1/local/payments/:checkoutId/start',
    async (request, reply) => {
      checkOrigin(request.headers.origin, request.ip, security);
      const { checkoutId } = request.params;
      assertUuid(checkoutId);
      const scenario = parseLocalScenario(request.body?.scenario);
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
      const result = await writeTransaction(db, async (tx) => {
        const key = request.headers['idempotency-key'];
        if (typeof key !== 'string' || !/^[a-zA-Z0-9_-]{8,160}$/.test(key))
          throw new DomainError('ValidationError');
        const attempt = await createAttempt(tx, owned.id, provider, 'local-payment-' + key);
        const reference = 'local-' + scenario + '-' + attempt.id;
        const current = (
          await sql<{
            provider_reference: string | null;
            state: string;
          }>`select provider_reference,state from payment_attempt where id=${attempt.id} for update`.execute(
            tx,
          )
        ).rows[0];
        if (!current) throw new DomainError('ResourceNotFound');
        if (current.provider_reference && current.provider_reference !== reference)
          throw new DomainError('Conflict');
        if (current.state === 'created')
          await sql`update payment_attempt set provider_reference=${reference},state='redirect_pending'
            where id=${attempt.id} and state='created'`.execute(tx);
        return { attemptId: attempt.id, scenario, checkoutId };
      });
      return reply.status(200).send({
        ...result,
        redirectUrl: '/local-payment/' + checkoutId + '?attempt=' + result.attemptId,
      });
    },
  );
  app.post<{ Params: { checkoutId: string }; Body: { attemptId: string } }>(
    '/api/v1/local/payments/:checkoutId/complete',
    async (request, reply) => {
      checkOrigin(request.headers.origin, request.ip, security);
      const { checkoutId } = request.params;
      const attemptId = request.body?.attemptId;
      assertUuid(checkoutId);
      assertUuid(attemptId);
      const owned = await readTransaction(db, (tx) =>
        getCheckoutOrderResult(
          tx,
          security.key,
          request.headers.cookie ?? '',
          security.publicOrigin,
          checkoutId,
        ),
      );
      const matched = await readTransaction(db, async (tx) => {
        const rows = await sql<{
          payment_id: string;
          order_id: string;
          provider_reference: string | null;
          state: string;
          amount_irr: string;
        }>`select a.payment_id,p.order_id,a.provider_reference,a.state,p.amount_irr::text
          from payment_attempt a join payment p on p.id=a.payment_id
          where a.id=${attemptId} and a.provider_code=${provider}`.execute(tx);
        return rows.rows[0] ?? null;
      });
      if (!matched || matched.order_id !== owned.id || !matched.provider_reference)
        throw new DomainError('ResourceNotFound');
      const reference = matched.provider_reference;
      const scenario = localPaymentScenarios.find(
        (s) => reference === 'local-' + s + '-' + attemptId,
      );
      if (!scenario) throw new DomainError('Conflict');
      if (['verify_timeout', 'verify_error', 'amount_mismatch'].includes(scenario))
        return reply.status(scenario === 'verify_timeout' ? 504 : 503).send({
          status: 'pending_reconciliation',
          scenario,
          message: 'Unverified payment must remain pending.',
        });
      const event = {
        providerCode: provider,
        externalEventId: 'local-payment:' + attemptId,
        attemptId,
        providerReference: reference,
        outcome:
          scenario === 'failed' || scenario === 'cancelled'
            ? ('failed' as const)
            : ('captured' as const),
        payloadHash: createHash('sha256')
          .update(JSON.stringify({ provider, reference, attemptId, scenario }))
          .digest('hex'),
        ...(scenario === 'cancelled'
          ? { failureCode: 'customer_cancelled' }
          : scenario === 'failed'
            ? { failureCode: 'issuer_declined' }
            : {}),
      };
      const detail = await writeTransaction(db, async (tx) => {
        const result = await applyProviderEvent(tx, event);
        if (scenario === 'duplicate_callback') await applyProviderEvent(tx, event);
        return result;
      });
      return reply.status(200).send({
        status: detail.state,
        scenario,
        checkoutId,
        replaySafe: scenario === 'duplicate_callback',
      });
    },
  );
}
