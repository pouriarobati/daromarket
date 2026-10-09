import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { readTransaction, writeTransaction } from '../../foundation/transaction.js';
import { recordStorefrontEvents } from '../../modules/analytics/application.js';
import { checkoutFunnel } from '../../modules/reporting/checkout-funnel.js';

await test(
  'checkout funnel dedupes semantic stages and joins authoritative payment outcomes',
  { timeout: 30_000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);

    const sessionCompleted = randomUUID();
    const sessionAbandoned = randomUUID();
    const sessionDirect = randomUUID();
    const orderId = randomUUID();
    const paymentId = randomUUID();
    const attemptId = randomUUID();

    t.after(async () => {
      await sql`delete from payment_attempt where payment_id=${paymentId}`.execute(database.db);
      await sql`delete from payment where id=${paymentId}`.execute(database.db);
      await sql`delete from checkout_order_attribution where order_id=${orderId}`.execute(
        database.db,
      );
      await sql`delete from storefront_analytics_event where session_id in (${sessionCompleted},${sessionAbandoned},${sessionDirect})`.execute(
        database.db,
      );
      await sql`delete from commerce_order where id=${orderId}`.execute(database.db);
      await database.close();
    });

    const now = (
      await sql<{
        occurredAt: string;
      }>`select (clock_timestamp() - interval '1 second')::text as "occurredAt"`.execute(
        database.db,
      )
    ).rows[0]!.occurredAt;
    const event = (
      sessionId: string,
      eventType: 'cart_view' | 'checkout_start' | 'checkout_step',
      dedupeKey: string,
      properties: Record<string, string | number | boolean> = {},
      resourceId: string | null = null,
    ) => ({
      eventId: randomUUID(),
      sessionId,
      eventType,
      resourceId,
      dedupeKey,
      path: '/checkout',
      properties,
      occurredAt: now,
    });

    const before = await readTransaction(database.db, (tx) => checkoutFunnel(tx, { days: 7 }));
    const beforeStage = Object.fromEntries(
      before.stages.map((item) => [item.stage, item.sessions]),
    );
    const beforeReach = before.reach;

    const accepted = await writeTransaction(database.db, (tx) =>
      recordStorefrontEvents(tx, {
        events: [
          event(sessionCompleted, 'cart_view', 'funnel:test:cart'),
          event(sessionCompleted, 'checkout_start', 'funnel:test:recipient'),
          event(
            sessionCompleted,
            'checkout_step',
            'funnel:test:shipping',
            { step: 'details_completed' },
            randomUUID(),
          ),
          event(
            sessionCompleted,
            'checkout_step',
            'funnel:test:review',
            { step: 'review_ready' },
            randomUUID(),
          ),
          event(
            sessionCompleted,
            'checkout_step',
            'funnel:test:order',
            { step: 'order_created' },
            orderId,
          ),
          event(
            sessionCompleted,
            'checkout_step',
            'funnel:test:order',
            { step: 'order_created' },
            orderId,
          ),
          event(sessionAbandoned, 'cart_view', 'funnel:test:cart'),
          event(sessionAbandoned, 'checkout_start', 'funnel:test:recipient'),
          event(sessionDirect, 'checkout_start', 'funnel:test:direct-recipient'),
        ],
      }),
    );
    assert.equal(accepted.accepted, 8);

    await sql`
      insert into commerce_order(
        id,order_number,status,payment_status,fulfillment_status,subtotal_irr,total_irr
      ) values(
        ${orderId},${'FNL-' + orderId.replaceAll('-', '').slice(0, 12).toUpperCase()},
        'confirmed','paid','unfulfilled',100000,100000
      )
    `.execute(database.db);
    await sql`
      insert into checkout_order_attribution(order_id,session_id)
      values(${orderId},${sessionCompleted})
    `.execute(database.db);
    await sql`
      insert into payment(id,order_id,amount_irr,state)
      values(${paymentId},${orderId},100000,'captured')
    `.execute(database.db);
    await sql`
      insert into payment_attempt(
        id,payment_id,attempt_no,provider_code,state,idempotency_key,completed_at
      ) values(
        ${attemptId},${paymentId},1,'test_provider','captured',
        ${'checkout-funnel-' + randomUUID()},now()
      )
    `.execute(database.db);

    const report = await readTransaction(database.db, (tx) => checkoutFunnel(tx, { days: 7 }));
    const stage = Object.fromEntries(report.stages.map((item) => [item.stage, item.sessions]));

    assert.equal(report.definitionVersion, 'sequential-v2');
    assert.equal(report.reach.cartSessions - beforeReach.cartSessions, 2);
    assert.equal(report.reach.recipientSessions - beforeReach.recipientSessions, 3);
    assert.equal(report.reach.shippingSessions - beforeReach.shippingSessions, 1);
    assert.equal(report.reach.reviewSessions - beforeReach.reviewSessions, 1);
    assert.equal(report.reach.orderCreatedSessions - beforeReach.orderCreatedSessions, 1);
    assert.equal(report.reach.paymentInitiatedSessions - beforeReach.paymentInitiatedSessions, 1);
    assert.equal(report.reach.paidSessions - beforeReach.paidSessions, 1);
    assert.equal((stage.cart ?? 0) - (beforeStage.cart ?? 0), 2);
    assert.equal((stage.recipient ?? 0) - (beforeStage.recipient ?? 0), 2);
    assert.equal((stage.shipping ?? 0) - (beforeStage.shipping ?? 0), 1);
    assert.equal((stage.review ?? 0) - (beforeStage.review ?? 0), 1);
    assert.equal((stage.order_created ?? 0) - (beforeStage.order_created ?? 0), 1);
    assert.equal((stage.payment_initiated ?? 0) - (beforeStage.payment_initiated ?? 0), 1);
    assert.equal((stage.paid ?? 0) - (beforeStage.paid ?? 0), 1);
    assert.equal(report.outcomes.orderCreatedSessions - before.outcomes.orderCreatedSessions, 1);
    assert.equal(
      report.outcomes.paymentInitiatedSessions - before.outcomes.paymentInitiatedSessions,
      1,
    );
    assert.equal(report.outcomes.paidSessions - before.outcomes.paidSessions, 1);
    assert.equal(report.outcomes.failedSessions - before.outcomes.failedSessions, 0);
    assert.equal(report.outcomes.cancelledSessions - before.outcomes.cancelledSessions, 0);
    assert.equal(report.outcomes.openSessions - before.outcomes.openSessions, 0);
  },
);
