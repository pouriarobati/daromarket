import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import type { BackendConfig } from '../../config/environment.js';
import type { SecurityConfig } from '../../config/security.js';
import { DomainError } from '../../foundation/domain-error.js';
import { readTransaction, writeTransaction, type Database } from '../../foundation/transaction.js';
import { getCheckoutOrderResult } from '../checkout/application.js';
import { applyProviderEvent, createAttempt } from './application.js';
import { recordDigipayPurchase } from './digipay-fulfillment.js';
import {
  DigipayGateway,
  isApprovedDigipayRedirectUrl,
  type DigipayInstallmentType,
  validDigipayProviderId,
  validDigipayTrackingCode,
} from './digipay.js';

const provider = 'digipay-upg';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function callbackPayload(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new DomainError('ValidationError');
  const value = body as Record<string, unknown>;
  if (
    !validDigipayProviderId(value.providerId) ||
    !validDigipayTrackingCode(value.trackingCode) ||
    !['SUCCESS', 'FAILURE'].includes(String(value.result)) ||
    ![5, 13].includes(Number(value.type))
  )
    throw new DomainError('ValidationError');
  const amount =
    typeof value.amount === 'number' && Number.isSafeInteger(value.amount)
      ? String(value.amount)
      : value.amount;
  if (typeof amount !== 'string' || !/^[1-9][0-9]{0,15}$/.test(amount))
    throw new DomainError('ValidationError');
  return {
    providerId: value.providerId,
    trackingCode: value.trackingCode,
    amount,
    result: value.result as 'SUCCESS' | 'FAILURE',
    type: Number(value.type) as DigipayInstallmentType,
  };
}

export function registerDigipayRoutes(
  app: FastifyInstance,
  db: Database,
  config: BackendConfig,
  security: SecurityConfig,
) {
  if (!config.digipay.enabled) return;
  const settings = config.digipay;
  if (
    !settings.username ||
    !settings.password ||
    !settings.clientId ||
    !settings.clientSecret ||
    !settings.sellerId ||
    !settings.supplierId ||
    !settings.categoryId ||
    !settings.productType
  )
    throw new Error('Digipay integration requires complete, approved merchant data');
  const gateway = new DigipayGateway({
    environment: settings.mode,
    username: settings.username,
    password: settings.password,
    clientId: settings.clientId,
    clientSecret: settings.clientSecret,
    timeoutMs: settings.timeoutMs,
    ...(settings.redirectHost ? { approvedLiveRedirectHost: settings.redirectHost } : {}),
  });
  app.post<{ Params: { checkoutId: string } }>(
    '/api/v1/payments/digipay/:checkoutId/start',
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

      // Fail closed on missing brand/product code or unapproved category/product-type mapping.
      // The Order snapshot, not the caller, is authoritative for customer and basket.
      const basket = await readTransaction(db, async (tx) => {
        const customer = (
          await sql<{
            guest_phone: string | null;
          }>`select guest_phone from checkout_attempt where id=${checkoutId} and order_id=${owned.id}`.execute(
            tx,
          )
        ).rows[0];
        const lines = (
          await sql<{
            sku_code: string | null;
            quantity: number;
            brand: string | null;
          }>`select l.sku_code,l.quantity,b.name brand
          from commerce_order_line l
          left join product p on p.id=l.product_id
          left join brand b on b.id=p.brand_id
          where l.order_id=${owned.id} order by l.position`.execute(tx)
        ).rows;
        if (
          !customer?.guest_phone ||
          !lines.length ||
          lines.some((x) => !x.sku_code || !x.brand || !x.quantity)
        )
          throw new DomainError('Conflict', { reasonCode: 'DigipayCatalogDataIncomplete' });
        return {
          cellNumber: customer.guest_phone,
          items: lines.map((x) => ({
            sellerId: settings.sellerId!,
            supplierId: settings.supplierId!,
            productCode: x.sku_code!,
            brand: x.brand!,
            productType: settings.productType!,
            count: x.quantity,
            categoryId: settings.categoryId!,
          })),
        };
      });
      // One provider ticket per Order until its outcome is reconciled.
      const expectedHost =
        settings.mode === 'uat' ? 'uatweb.mydigipay.info' : (settings.redirectHost ?? '');
      const claim = await writeTransaction(db, async (tx) => {
        const attempt = await createAttempt(tx, owned.id, provider, 'digipay-upg-start-' + key);
        if (attempt.state === 'redirect_pending' && attempt.providerReference) {
          const stored = (
            await sql<{ provider_redirect_url: string | null }>`
              select provider_redirect_url from payment_attempt where id=${attempt.id} for update
            `.execute(tx)
          ).rows[0];
          const redirectUrl = stored?.provider_redirect_url;
          if (isApprovedDigipayRedirectUrl(redirectUrl, expectedHost))
            return { kind: 'ready' as const, redirectUrl };
          return { kind: 'pending' as const };
        }
        if (attempt.state !== 'created') return { kind: 'pending' as const };
        const updated = (
          await sql<{ id: string }>`update payment_attempt set state='redirect_pending'
          where id=${attempt.id} and state='created' and provider_reference is null
          returning id`.execute(tx)
        ).rows;
        return updated.length
          ? { kind: 'claimed' as const, attemptId: attempt.id }
          : { kind: 'pending' as const };
      });
      if (claim.kind === 'ready') return reply.send({ redirectUrl: claim.redirectUrl });
      if (claim.kind !== 'claimed')
        return reply.status(409).send({
          code: 'PaymentInitiationPending',
          message: 'Existing Digipay ticket needs reconciliation. No duplicate ticket created.',
        });
      // A PSP timeout leaves the claim pending: never re-issue an ambiguous ticket.
      const created = await gateway.request({
        providerId: claim.attemptId,
        amountIrr: owned.totalIrr,
        cellNumber: basket.cellNumber,
        basketId: owned.id,
        items: basket.items,
        callbackUrl: security.publicOrigin + '/api/payments/digipay/callback/',
      });
      await writeTransaction(db, async (tx) => {
        const updated = (
          await sql<{ id: string }>`update payment_attempt
          set provider_reference=${created.ticket},provider_redirect_url=${created.redirectUrl}
          where id=${claim.attemptId} and provider_code=${provider}
            and state='redirect_pending' and provider_reference is null
          returning id`.execute(tx)
        ).rows;
        if (updated.length !== 1) throw new DomainError('Conflict');
      });
      return reply.send({ redirectUrl: created.redirectUrl });
    },
  );

  // Digipay posts x-www-form-urlencoded data to the merchant callback. This is
  // untrusted user-controlled input; only server-to-server VERIFY can capture.
  app.addContentTypeParser(
    'application/x-www-form-urlencoded',
    { parseAs: 'string', bodyLimit: 8192 },
    (_request, body, done) => {
      try {
        const form = new URLSearchParams(body as string);
        const data: Record<string, string> = {};
        for (const [key, value] of form.entries()) {
          if (Object.hasOwn(data, key)) throw new Error('Duplicate form parameter');
          data[key] = value;
        }
        done(null, data);
      } catch {
        done(new Error('Invalid payment callback form'), undefined);
      }
    },
  );
  app.post<{ Body: unknown }>(
    '/api/v1/payments/digipay/callback',
    { bodyLimit: 8192 },
    async (request, reply) => {
      const callback = callbackPayload(request.body);
      const record = await readTransaction(db, async (tx) => {
        const rows = (
          await sql<{
            attempt_id: string;
            checkout_id: string | null;
            state: string;
            attempt_state: string;
            amount_irr: string;
            order_total: string;
            ticket: string | null;
          }>`select pa.id attempt_id,ca.id checkout_id,p.state,pa.state attempt_state,
            p.amount_irr::text,o.total_irr::text order_total,pa.provider_reference ticket
          from payment_attempt pa join payment p on p.id=pa.payment_id
          join commerce_order o on o.id=p.order_id
          left join checkout_attempt ca on ca.order_id=o.id
          where pa.id=${callback.providerId} and pa.provider_code=${provider}
          limit 1`.execute(tx)
        ).rows;
        return rows[0] ?? null;
      });
      if (!record?.checkout_id || !record.ticket) throw new DomainError('ResourceNotFound');
      const persistedTicket = record.ticket;
      if (record.state === 'captured') {
        return reply.send({
          checkoutId: record.checkout_id,
          status: record.attempt_state === 'captured' ? 'paid' : 'pending_reconciliation',
        });
      }
      if (
        record.amount_irr !== callback.amount ||
        record.order_total !== callback.amount ||
        callback.result !== 'SUCCESS'
      )
        return reply.send({ checkoutId: record.checkout_id, status: 'pending_reconciliation' });
      try {
        const verified = await gateway.verify({
          providerId: callback.providerId,
          trackingCode: callback.trackingCode,
          type: callback.type,
          expectedAmountIrr: record.amount_irr,
        });
        const result = await writeTransaction(db, async (tx) => {
          const outcome = await applyProviderEvent(tx, {
            providerCode: provider,
            externalEventId: verified.providerEventId,
            attemptId: record.attempt_id,
            providerReference: persistedTicket,
            outcome: verified.outcome,
            payloadHash: verified.payloadHash,
          });
          if (outcome.state === 'captured') {
            const attemptState = (
              await sql<{ state: string }>`
              select state from payment_attempt
              where id=${record.attempt_id} and provider_code=${provider}
              for update
            `.execute(tx)
            ).rows[0]?.state;
            if (attemptState !== 'captured')
              throw new DomainError('Conflict', {
                reasonCode: 'DigipayCapturedByCompetingProvider',
              });
            await recordDigipayPurchase(tx, {
              attemptId: record.attempt_id,
              trackingCode: callback.trackingCode,
              type: callback.type,
              amountIrr: record.amount_irr,
            });
          }
          return outcome;
        });
        return reply.send({
          checkoutId: record.checkout_id,
          status: result.state === 'captured' ? 'paid' : 'pending_reconciliation',
        });
      } catch {
        // Uncertain PSP state must NOT be converted to captured/failed.
        return reply.send({ checkoutId: record.checkout_id, status: 'pending_reconciliation' });
      }
    },
  );
}
