import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import {
  loadBackendConfig,
  readDatabaseConfig,
  assertTestDatabase,
} from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import {
  processTapinRegistrations,
  processTapinStatusSync,
} from '../../modules/shipping/tapin-fulfillment.js';
import {
  TapinError,
  type TapinClient,
  type TapinRegistration,
  type TapinStatus,
} from '../../modules/shipping/tapin.js';

type Case = {
  paymentStatus: 'paid' | 'unpaid';
  registrationState: 'pending' | 'registering';
  leaseExpired?: boolean;
  weightG: number | null;
  postalCode?: string;
  outcome?: () => TapinRegistration;
};

await test(
  'Tapin worker registers paid shipments once, never retries uncertain outcomes and syncs status',
  { timeout: 30_000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);
    const fixtureConfig = readDatabaseConfig(process.env, true);
    assertTestDatabase(fixtureConfig, config.environment, true);
    const fixtureDatabase = createDatabase(fixtureConfig, logger);
    const db = database.db;
    const fixtureDb = fixtureDatabase.db;

    const suffix = randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase();
    const providerOrderId = '9' + String(Date.now()).slice(-9);
    const barcode = 'BC' + suffix;
    const cases: Record<string, Case> = {
      POSTOK: {
        paymentStatus: 'paid',
        registrationState: 'pending',
        weightG: 250,
        outcome: () => ({ orderId: providerOrderId, barcode, status: 1 }),
      },
      UNPAID: { paymentStatus: 'unpaid', registrationState: 'pending', weightG: 250 },
      NOWEIGHT: { paymentStatus: 'paid', registrationState: 'pending', weightG: null },
      // Invalid locally (postal code), so nothing may be sent to the carrier.
      BADPOSTAL: {
        paymentStatus: 'paid',
        registrationState: 'pending',
        weightG: 250,
        postalCode: '123',
      },
      STUCK: {
        paymentStatus: 'paid',
        registrationState: 'registering',
        leaseExpired: true,
        weightG: 250,
      },
      OUTAGE: {
        paymentStatus: 'paid',
        registrationState: 'pending',
        weightG: 250,
        outcome: () => {
          throw new TapinError('Unavailable');
        },
      },
      REJECTED: {
        paymentStatus: 'paid',
        registrationState: 'pending',
        weightG: 250,
        outcome: () => {
          throw new TapinError('Rejected', 42);
        },
      },
    };
    const ids = Object.fromEntries(
      Object.keys(cases).map((key) => [
        key,
        { orderId: randomUUID(), shipmentId: randomUUID(), orderNumber: `TAP-${key}-${suffix}` },
      ]),
    ) as Record<string, { orderId: string; shipmentId: string; orderNumber: string }>;
    const byOrderNumber = new Map(
      Object.entries(cases).map(([key, value]) => [ids[key]!.orderNumber, value]),
    );
    const orderIds = Object.values(ids).map((row) => row.orderId);
    const shipmentIds = Object.values(ids).map((row) => row.shipmentId);

    // Fake carrier: records every registration and answers only this test's orders.
    const registrationCalls: string[] = [];
    let providerStatus: TapinStatus | null = null;
    const tapin = {
      registerOrder(input: { manualId: string }): Promise<TapinRegistration> {
        registrationCalls.push(input.manualId);
        const outcome = byOrderNumber.get(input.manualId)?.outcome;
        return outcome
          ? Promise.resolve().then(outcome)
          : Promise.reject(new TapinError('Rejected'));
      },
      registerTipaxOrder(input: { manualId: string }): Promise<TapinRegistration> {
        registrationCalls.push('tipax:' + input.manualId);
        return Promise.reject(new TapinError('Rejected'));
      },
      bulkStatus(orderIds: string[]): Promise<TapinStatus[]> {
        return Promise.resolve(
          providerStatus && orderIds.includes(providerStatus.orderId) ? [providerStatus] : [],
        );
      },
      bulkTipaxStatus(): Promise<[]> {
        return Promise.resolve([]);
      },
    } as unknown as TapinClient;

    async function shipment(key: string) {
      return (
        await sql<{
          status: string;
          registration_state: string;
          registration_error_code: string | null;
          registration_next_attempt_at: Date | null;
          registration_attempts: number;
          provider_order_id: string | null;
          tracking_code: string | null;
          shipped_at: Date | null;
          version: string;
          fulfillment_status: string;
        }>`
          select s.status,s.registration_state,s.registration_error_code,
            s.registration_next_attempt_at,s.registration_attempts,s.provider_order_id,
            s.tracking_code,s.shipped_at,s.version::text,o.fulfillment_status
          from shipment s join commerce_order o on o.id=s.order_id
          where s.id=${ids[key]!.shipmentId}
        `.execute(db)
      ).rows[0]!;
    }
    const ours = () => registrationCalls.filter((call) => call.endsWith('-' + suffix));

    try {
      for (const [key, spec] of Object.entries(cases)) {
        const row = ids[key]!;
        await sql`
          insert into commerce_order(
            id,order_number,status,payment_status,fulfillment_status,
            customer_name,customer_phone,customer_email,
            subtotal_irr,discount_irr,shipping_irr,tax_irr,total_irr,
            delivery_province,delivery_city,delivery_address_line1,delivery_postal_code
          ) values(
            ${row.orderId},${row.orderNumber},'confirmed',${spec.paymentStatus},'unfulfilled',
            'Integration Receiver','09120000000',null,
            500000,0,0,0,500000,
            'Tehran','Tehran','Test street 1',${spec.postalCode ?? '1234567890'}
          )
        `.execute(fixtureDb);
        await sql`
          insert into commerce_order_line(
            id,order_id,title,quantity,unit_price_irr,line_total_irr,position,shipping_weight_g
          ) values(
            ${randomUUID()},${row.orderId},'Integration item',2,250000,500000,0,${spec.weightG}
          )
        `.execute(fixtureDb);
        await sql`
          insert into shipment(
            id,order_id,status,method_code,method_name,provider_code,provider_service_code,
            provider_province_code,provider_city_code,provider_order_type,provider_box_id,
            provider_package_weight_g,provider_register_type,provider_content_type,
            provider_pay_type,provider_employee_code,registration_state,registration_lease_until
          ) values(
            ${row.shipmentId},${row.orderId},'pending','tapin-post','Tapin Post','tapin','post',
            1,1,1,1,100,1,1,1,-1,${spec.registrationState},
            ${spec.leaseExpired ? sql`now()-interval '5 minutes'` : null}
          )
        `.execute(fixtureDb);
      }

      await processTapinRegistrations(db, tapin, 50);

      // Only the three paid, weighed, pending shipments reach the carrier.
      assert.deepEqual(ours().sort(), [
        ids['OUTAGE']!.orderNumber,
        ids['POSTOK']!.orderNumber,
        ids['REJECTED']!.orderNumber,
      ]);
      const registered = await shipment('POSTOK');
      assert.equal(registered.registration_state, 'registered');
      assert.equal(registered.provider_order_id, providerOrderId);
      assert.equal(registered.tracking_code, barcode);
      assert.equal(registered.status, 'ready');
      assert.equal(registered.fulfillment_status, 'processing');
      assert.equal(registered.registration_attempts, 1);

      assert.equal((await shipment('UNPAID')).registration_state, 'pending');
      assert.equal((await shipment('UNPAID')).registration_attempts, 0);
      for (const [key, code] of [
        ['NOWEIGHT', 'ShippingProductWeightMissing'],
        ['BADPOSTAL', 'TapinRegistrationDataInvalid'],
        ['STUCK', 'TapinRegistrationOutcomeUnknown'],
        ['OUTAGE', 'TapinRegistrationOutcomeUnknown'],
        ['REJECTED', 'TapinRejected:42'],
      ] as const) {
        const row = await shipment(key);
        assert.equal(row.registration_state, 'failed', key);
        assert.equal(row.registration_error_code, code, key);
        assert.equal(row.registration_next_attempt_at, null, key);
        assert.equal(row.provider_order_id, null, key);
      }

      // A second pass must never register any of them again (no double carrier billing).
      await processTapinRegistrations(db, tapin, 50);
      assert.equal(ours().length, 3);
      assert.equal((await shipment('POSTOK')).registration_attempts, 1);

      providerStatus = { orderId: providerOrderId, barcode, status: 5 };
      assert.ok((await processTapinStatusSync(db, tapin)) >= 1);
      const shipped = await shipment('POSTOK');
      assert.equal(shipped.status, 'shipped');
      assert.ok(shipped.shipped_at);
      assert.equal(shipped.fulfillment_status, 'shipped');
      const transitions = (
        await sql<{ from_status: string; to_status: string }>`
          select from_status,to_status from shipment_event
          where shipment_id=${ids['POSTOK']!.shipmentId} order by occurred_at,id
        `.execute(db)
      ).rows;
      assert.deepEqual(transitions.at(-1), { from_status: 'ready', to_status: 'shipped' });

      // An unchanged carrier status is a no-op.
      await processTapinStatusSync(db, tapin);
      assert.equal((await shipment('POSTOK')).version, shipped.version);
    } finally {
      await sql`
        delete from sms_delivery_log where source_kind='shipment' and source_id in (
          select id from shipment_event where shipment_id in (${sql.join(shipmentIds)})
        )
      `.execute(fixtureDb);
      await sql`
        delete from admin_notification where resource_type='Order' and resource_id in (${sql.join(orderIds)})
      `.execute(fixtureDb);
      await sql`delete from shipment where id in (${sql.join(shipmentIds)})`.execute(fixtureDb);
      await sql`delete from commerce_order where id in (${sql.join(orderIds)})`.execute(fixtureDb);
      await fixtureDatabase.close();
      await database.close();
    }
  },
);
