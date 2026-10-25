import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { readTransaction, writeTransaction } from '../../foundation/transaction.js';
import { recordStorefrontEvents } from '../../modules/analytics/application.js';
import { recordCustomerSignupAttribution } from '../../modules/analytics/signup-attribution.js';
import { acquisitionSources } from '../../modules/reporting/acquisition.js';

await test(
  'first-party source funnel binds only trusted signups and paid commerce orders',
  { timeout: 30_000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);
    const sessionId = randomUUID();
    const customerId = randomUUID();
    const orderId = randomUUID();
    const campaign = 'qa-' + randomUUID().slice(0, 13);
    const now = new Date(Date.now() - 1000).toISOString();

    t.after(async () => {
      await sql`delete from checkout_order_attribution where order_id=${orderId}`.execute(
        database.db,
      );
      await sql`delete from customer_signup_attribution where customer_id=${customerId}`.execute(
        database.db,
      );
      await sql`delete from storefront_analytics_event where session_id=${sessionId}`.execute(
        database.db,
      );
      await sql`delete from commerce_order where id=${orderId}`.execute(database.db);
      await sql`delete from customer_profile where principal_id=${customerId}`.execute(database.db);
      await sql`delete from identity_principal where id=${customerId}`.execute(database.db);
      await database.close();
    });

    const event = (
      eventType: 'page_view' | 'add_to_cart' | 'checkout_start' | 'purchase',
      properties: Record<string, string | number | boolean> = {},
    ) => ({
      eventId: randomUUID(),
      sessionId,
      eventType,
      resourceId: null,
      dedupeKey: null,
      path: '/product/p?secret=discarded',
      properties,
      occurredAt: now,
    });

    await writeTransaction(database.db, (tx) =>
      recordStorefrontEvents(tx, {
        events: [
          event('page_view', {
            source: 'qa-source',
            medium: 'integration',
            campaign,
            torobClid: 'private-click-id',
            normalizedQuery: 'must never be saved',
          }),
          event('page_view', { source: 'direct', medium: 'none' }),
          event('add_to_cart'),
          event('checkout_start'),
          event('purchase', { totalIrr: '999999999' }),
        ],
      }),
    );

    await sql`insert into identity_principal(id,realm,status)
      values(${customerId},'customer','active')`.execute(database.db);
    await sql`insert into customer_profile(principal_id) values(${customerId})`.execute(
      database.db,
    );
    await writeTransaction(database.db, (tx) =>
      recordCustomerSignupAttribution(tx, customerId, sessionId),
    );
    // Idempotent attribution must not inflate registration counts.
    await writeTransaction(database.db, (tx) =>
      recordCustomerSignupAttribution(tx, customerId, sessionId),
    );

    await sql`
      insert into commerce_order(
        id,order_number,status,payment_status,fulfillment_status,subtotal_irr,total_irr
      ) values(
        ${orderId},${'SRC-' + orderId.replaceAll('-', '').slice(0, 12).toUpperCase()},
        'confirmed','paid','unfulfilled',150000,150000
      )
    `.execute(database.db);
    await sql`insert into checkout_order_attribution(order_id,session_id)
      values(${orderId},${sessionId})`.execute(database.db);

    const report = await readTransaction(database.db, acquisitionSources);
    const source = report.find((item) => item.campaign === campaign);
    assert.ok(source);
    assert.equal(source.source, 'qa-source');
    assert.equal(source.medium, 'integration');
    assert.equal(source.sessions, 1);
    assert.equal(source.addToCartSessions, 1);
    assert.equal(source.checkoutSessions, 1);
    assert.equal(source.registrations, 1);
    assert.equal(source.orders, 1);
    assert.equal(source.paidOrders, 1);
    assert.equal(source.paidSessions, 1);
    assert.equal(source.revenueIrr, '150000');
    assert.equal(source.conversionRate, 100);

    const telemetry = (
      await sql<{ path: string; properties: Record<string, unknown> }>`
        select path,properties from storefront_analytics_event
        where session_id=${sessionId} and event_type='page_view'
          and properties->>'source'='qa-source'
      `.execute(database.db)
    ).rows[0]!;
    assert.equal(telemetry.path, '/product/p');
    assert.equal(telemetry.properties['torobClid'], 'private-click-id');
    assert.equal(telemetry.properties['normalizedQuery'], undefined);
  },
);
