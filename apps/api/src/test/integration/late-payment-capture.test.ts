import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { readTransaction, writeTransaction } from '../../foundation/transaction.js';
import { createAttempt, applyProviderEvent } from '../../modules/payment/application.js';
import { reconciliationReport } from '../../modules/operations/reconciliation.js';

await test(
  'late provider capture is durably recorded and routed to reconciliation after reservation expiry',
  { timeout: 20_000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const db = database.db;

    const cartId = randomUUID();
    const checkoutId = randomUUID();
    const orderId = randomUUID();
    const reservationId = randomUUID();
    const externalEventId = 'late-capture-' + randomUUID();
    let paymentId: string | null = null;

    t.after(async () => {
      if (paymentId) {
        // Audit/outbox records are intentionally append-only for the runtime role and use opaque UUIDs,
        // so this fixture never deletes them.
        await sql`delete from payment_provider_event where attempt_id in (
          select id from payment_attempt where payment_id=${paymentId}
        )`.execute(db);
        await sql`delete from payment_attempt where payment_id=${paymentId}`.execute(db);
        await sql`delete from payment where id=${paymentId}`.execute(db);
      }
      await sql`delete from admin_notification
        where dedupe_key=${'payment-captured-reconciliation:test_provider:' + externalEventId}`.execute(
        db,
      );
      await sql`update commerce_order set reservation_id=null where id=${orderId}`.execute(db);
      await sql`delete from inventory_reservation where id=${reservationId}`.execute(db);
      await sql`delete from checkout_attempt where id=${checkoutId}`.execute(db);
      await sql`delete from cart where id=${cartId}`.execute(db);
      await sql`delete from commerce_order where id=${orderId}`.execute(db);
      await database.close();
    });

    await sql`
      insert into cart(id,anonymous_token_hash)
      values(${cartId},${randomBytes(32)})
    `.execute(db);
    await sql`
      insert into commerce_order(
        id,order_number,status,payment_status,fulfillment_status,subtotal_irr,total_irr
      ) values(
        ${orderId},${'LATE-' + orderId.replaceAll('-', '').slice(0, 12).toUpperCase()},
        'pending','unpaid','unfulfilled',100000,100000
      )
    `.execute(db);
    await sql`
      insert into checkout_attempt(
        id,cart_id,cart_version,state,guest_phone,province,city,address_line1,order_id
      ) values(
        ${checkoutId},${cartId},1,'order_created','09121234567',
        'تهران','تهران','آدرس تست',${orderId}
      )
    `.execute(db);
    await sql`
      insert into inventory_reservation(
        id,checkout_attempt_id,order_id,state,expires_at,created_at
      ) values(
        ${reservationId},${checkoutId},${orderId},'held',
        now()+interval '1 minute',now()-interval '2 minutes'
      )
    `.execute(db);
    await sql`update commerce_order set reservation_id=${reservationId} where id=${orderId}`.execute(
      db,
    );

    await assert.rejects(
      writeTransaction(db, async (tx) => {
        await sql`update commerce_order set status='cancelled' where id=${orderId}`.execute(tx);
        await createAttempt(tx, orderId, 'test_provider', 'cancelled-' + randomUUID());
      }),
      (error: unknown) => error instanceof Error && 'code' in error && error.code === 'Conflict',
    );

    const attempt = await writeTransaction(db, (tx) =>
      createAttempt(tx, orderId, 'test_provider', 'late-capture-' + randomUUID()),
    );
    paymentId = attempt.paymentId;
    // The attempt starts while the order is payable; cancellation/expiry happens
    // before the provider's delayed capture arrives.
    await writeTransaction(db, async (tx) => {
      await sql`update commerce_order set status='cancelled',fulfillment_status='cancelled' where id=${orderId}`.execute(
        tx,
      );
      await sql`update inventory_reservation set state='expired',expires_at=now()-interval '1 minute' where id=${reservationId}`.execute(
        tx,
      );
    });

    const captured = await writeTransaction(db, (tx) =>
      applyProviderEvent(tx, {
        providerCode: 'test_provider',
        externalEventId,
        attemptId: attempt.id,
        providerReference: 'late-provider-ref-' + orderId.slice(0, 8),
        outcome: 'captured',
        payloadHash: 'b'.repeat(64),
      }),
    );
    assert.equal(captured.state, 'captured');

    const facts = (
      await sql<{
        payment_state: string;
        payment_status: string;
        order_status: string;
        reservation_state: string;
        provider_events: string;
      }>`
        select p.state payment_state,o.payment_status,o.status order_status,
          r.state reservation_state,
          (select count(*)::text from payment_provider_event e where e.attempt_id=${attempt.id})
            provider_events
        from payment p
        join commerce_order o on o.id=p.order_id
        join inventory_reservation r on r.id=o.reservation_id
        where p.id=${paymentId}
      `.execute(db)
    ).rows[0]!;
    assert.deepEqual(facts, {
      payment_state: 'captured',
      payment_status: 'paid',
      order_status: 'cancelled',
      reservation_state: 'expired',
      provider_events: '1',
    });

    const notification = (
      await sql<{ count: string }>`
        select count(*)::text count from admin_notification
        where dedupe_key=${'payment-captured-reconciliation:test_provider:' + externalEventId}
          and severity='error'
      `.execute(db)
    ).rows[0]!;
    assert.equal(notification.count, '1');

    const report = await readTransaction(db, (tx) => reconciliationReport(tx));
    assert.equal(
      report.items.some(
        (item) =>
          item.orderId === orderId &&
          item.paymentId === paymentId &&
          item.code === 'paid_reservation_not_committed' &&
          item.severity === 'critical',
      ),
      true,
    );

    const replay = await writeTransaction(db, (tx) =>
      applyProviderEvent(tx, {
        providerCode: 'test_provider',
        externalEventId,
        attemptId: attempt.id,
        providerReference: 'late-provider-ref-' + orderId.slice(0, 8),
        outcome: 'captured',
        payloadHash: 'b'.repeat(64),
      }),
    );
    assert.equal(replay.state, 'captured');
    const eventCount = (
      await sql<{ count: string }>`
        select count(*)::text count from payment_provider_event
        where provider_code='test_provider' and external_event_id=${externalEventId}
      `.execute(db)
    ).rows[0]!;
    assert.equal(eventCount.count, '1');
  },
);
