import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { BackendConfig } from '../../config/environment.js';
import type { SecurityConfig } from '../../config/security.js';
import { DomainError } from '../../foundation/domain-error.js';
import { readTransaction, writeTransaction, type Database } from '../../foundation/transaction.js';
import * as checkout from '../checkout/application.js';
import { createAttempt, applyProviderEvent } from './application.js';

export const LOCAL_PAYMENT_SCENARIOS = [
  'success',
  'failed',
  'cancelled',
  'timeout',
  'duplicate_callback',
  'late_success',
  'amount_mismatch',
] as const;
export type LocalPaymentScenario = (typeof LOCAL_PAYMENT_SCENARIOS)[number];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
export function localPaymentEnabled(
  config: BackendConfig,
  security: SecurityConfig,
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  const url = new URL(config.database.url);
  const publicUrl = new URL(security.publicOrigin);
  return (
    config.environment === 'development' &&
    env['DARO_LOCAL_PAYMENT_SIMULATOR'] === 'true' &&
    env['DARO_SMS_OUTBOUND_ENABLED'] !== 'true' &&
    LOOPBACK.has(config.host) &&
    LOOPBACK.has(url.hostname) &&
    url.pathname === '/daromarket' &&
    LOOPBACK.has(publicUrl.hostname) &&
    publicUrl.protocol === 'http:'
  );
}
function localRequest(request: FastifyRequest, security: SecurityConfig): boolean {
  const remote = request.socket.remoteAddress?.replace(/^::ffff:/, '');
  const host = request.hostname;
  return (
    !!remote &&
    LOOPBACK.has(remote) &&
    LOOPBACK.has(host) &&
    request.headers.origin === security.publicOrigin
  );
}
function validScenario(value: unknown): value is LocalPaymentScenario {
  return (
    typeof value === 'string' && (LOCAL_PAYMENT_SCENARIOS as readonly string[]).includes(value)
  );
}
export function simulationEvents(scenario: LocalPaymentScenario, attemptId: string) {
  if (scenario === 'timeout' || scenario === 'amount_mismatch') return [];
  if (scenario === 'failed' || scenario === 'cancelled')
    return [
      {
        outcome: 'failed' as const,
        externalEventId: 'local:' + attemptId + ':failed',
        failureCode: scenario === 'cancelled' ? 'customer_cancelled' : 'payment_failed',
      },
    ];
  if (scenario === 'late_success')
    return [
      {
        outcome: 'failed' as const,
        externalEventId: 'local:' + attemptId + ':failed',
        failureCode: 'provider_temporary_failure',
      },
      {
        outcome: 'captured' as const,
        externalEventId: 'local:' + attemptId + ':captured',
        failureCode: null,
      },
    ];
  const event = {
    outcome: 'captured' as const,
    externalEventId: 'local:' + attemptId + ':captured',
    failureCode: null,
  };
  return scenario === 'duplicate_callback' ? [event, event] : [event];
}
export function registerLocalPaymentSimulator(
  instance: FastifyInstance,
  db: Database,
  config: BackendConfig,
  security: SecurityConfig,
) {
  if (!localPaymentEnabled(config, security)) return;
  instance.post<{ Params: { checkoutId: string }; Body: { scenario: string } }>(
    '/api/v1/local/payment-simulator/:checkoutId/start',
    async (request, reply) => {
      if (!localRequest(request, security)) throw new DomainError('PermissionDenied');
      const { checkoutId } = request.params;
      const scenario = request.body?.scenario;
      if (!UUID.test(checkoutId) || !validScenario(scenario))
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
      const attempt = await writeTransaction(db, (tx) =>
        createAttempt(tx, owner.id, 'local_simulator', 'local:' + checkoutId + ':' + scenario),
      );
      return reply.send({
        attemptId: attempt.id,
        checkoutId,
        scenario,
        redirectUrl:
          '/checkout/' +
          checkoutId +
          '/payment-simulator?attemptId=' +
          encodeURIComponent(attempt.id),
      });
    },
  );
  instance.post<{ Params: { checkoutId: string }; Body: { attemptId: string } }>(
    '/api/v1/local/payment-simulator/:checkoutId/return',
    async (request, reply) => {
      if (!localRequest(request, security)) throw new DomainError('PermissionDenied');
      const { checkoutId } = request.params;
      const attemptId = request.body?.attemptId;
      if (!UUID.test(checkoutId) || typeof attemptId !== 'string' || !UUID.test(attemptId))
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
      const selection = await readTransaction(db, async (tx) => {
        const r = (
          await sql<{ idempotency_key: string; order_id: string; provider_code: string }>`
          select a.idempotency_key,p.order_id,a.provider_code from payment_attempt a
          join payment p on p.id=a.payment_id
          where a.id=${attemptId}
        `.execute(tx)
        ).rows[0];
        if (
          !r ||
          r.order_id !== owner.id ||
          r.provider_code !== 'local_simulator' ||
          !r.idempotency_key.startsWith('local:' + checkoutId + ':')
        )
          throw new DomainError('ResourceNotFound');
        const scenario = r.idempotency_key.slice(('local:' + checkoutId + ':').length);
        if (!validScenario(scenario)) throw new DomainError('ResourceNotFound');
        return scenario;
      });
      const events = simulationEvents(selection, attemptId);
      const reference = 'local-' + attemptId;
      let paymentStatus: string = owner.paymentStatus;
      await writeTransaction(db, async (tx) => {
        for (const event of events) {
          const result = await applyProviderEvent(tx, {
            providerCode: 'local_simulator',
            attemptId,
            providerReference: reference,
            externalEventId: event.externalEventId,
            outcome: event.outcome,
            payloadHash: createHash('sha256')
              .update(JSON.stringify({ checkoutId, attemptId, scenario: selection, ...event }))
              .digest('hex'),
            failureCode: event.failureCode,
          });
          paymentStatus = result.state;
        }
      });
      return reply.send({
        scenario: selection,
        paymentStatus,
        result: events.length ? (paymentStatus === 'captured' ? 'success' : 'failed') : 'pending',
        returnUrl: '/checkout/' + checkoutId,
      });
    },
  );
}
