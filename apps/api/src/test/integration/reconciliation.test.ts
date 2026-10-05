import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { readTransaction, serviceActor, writeTransaction } from '../../foundation/transaction.js';
import {
  expireReservationRepair,
  reconciliationReport,
} from '../../modules/operations/reconciliation.js';

await test(
  'reconciliation surfaces divergence and only explicit stale-reservation repair mutates state',
  { timeout: 30_000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);
    const suffix = randomUUID().slice(0, 8);
    const cartId = randomUUID();
    const attemptId = randomUUID();
    const orderId = randomUUID();
    const reservationId = randomUUID();
    const paymentId = randomUUID();
    const orderNumber = ('REC-' + suffix).toUpperCase();
    const anonymousTokenHex = randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '');

    t.after(async () => {
      await sql`delete from admin_notification where resource_type='Order' and resource_id=${orderId}`.execute(
        database.db,
      );
      await sql`update commerce_order set reservation_id=null where id=${orderId}`.execute(
        database.db,
      );
      await sql`delete from inventory_reservation where id=${reservationId}`.execute(database.db);
      await sql`delete from payment where id=${paymentId}`.execute(database.db);
      await sql`
        update checkout_attempt set state='abandoned',order_id=null where id=${attemptId}
      `.execute(database.db);
      await sql`delete from commerce_order where id=${orderId}`.execute(database.db);
      await sql`delete from checkout_attempt where id=${attemptId}`.execute(database.db);
      await sql`delete from cart where id=${cartId}`.execute(database.db);
      await database.close();
    });

    await sql`
      insert into cart(id,state,anonymous_token_hash)
      values(${cartId},'active',decode(${anonymousTokenHex},'hex'))
    `.execute(database.db);
    await sql`
      insert into checkout_attempt(
        id,cart_id,cart_version,state,guest_phone,province,city,address_line1
      ) values(
        ${attemptId},${cartId},1,'open','09000000000','Tehran','Tehran','Test address'
      )
    `.execute(database.db);
    await sql`
      insert into commerce_order(
        id,order_number,status,payment_status,fulfillment_status,
        subtotal_irr,discount_irr,shipping_irr,tax_irr,total_irr,checkout_attempt_id
      ) values(
        ${orderId},${orderNumber},'pending','unpaid','unfulfilled',
        100000,0,0,0,100000,${attemptId}
      )
    `.execute(database.db);
    await sql`
      update checkout_attempt set state='order_created',order_id=${orderId}
      where id=${attemptId}
    `.execute(database.db);
    await sql`
      insert into inventory_reservation(
        id,checkout_attempt_id,order_id,state,expires_at,created_at,updated_at
      )
      values(
        ${reservationId},${attemptId},${orderId},'held',
        now()-interval '1 minute',now()-interval '16 minutes',now()-interval '16 minutes'
      )
    `.execute(database.db);
    await sql`
      update commerce_order set reservation_id=${reservationId} where id=${orderId}
    `.execute(database.db);
    await sql`
      insert into payment(id,order_id,amount_irr,state)
      values(${paymentId},${orderId},90000,'captured')
    `.execute(database.db);

    const before = await readTransaction(database.db, (tx) => reconciliationReport(tx));
    const codes = before.items.filter((item) => item.orderId === orderId).map((item) => item.code);
    assert.ok(codes.includes('stale_held_reservation'));
    assert.ok(codes.includes('payment_order_state_mismatch'));
    assert.ok(codes.includes('payment_amount_mismatch'));

    const repair = await writeTransaction(database.db, (tx) =>
      expireReservationRepair(tx, serviceActor('reconciliation-test'), reservationId),
    );
    assert.deepEqual(repair, { reservationId, state: 'expired' });

    const states = (
      await sql<{
        reservation_state: string;
        order_status: string;
        order_payment_status: string;
        payment_state: string;
        payment_amount_irr: string;
      }>`
        select r.state reservation_state,o.status order_status,
          o.payment_status order_payment_status,p.state payment_state,
          p.amount_irr::text payment_amount_irr
        from inventory_reservation r
        join commerce_order o on o.id=r.order_id
        join payment p on p.order_id=o.id
        where r.id=${reservationId}
      `.execute(database.db)
    ).rows[0]!;
    assert.equal(states.reservation_state, 'expired');
    assert.equal(states.order_status, 'cancelled');
    assert.equal(states.order_payment_status, 'unpaid');
    assert.equal(states.payment_state, 'captured');
    assert.equal(states.payment_amount_irr, '90000');

    const after = await readTransaction(database.db, (tx) => reconciliationReport(tx));
    const afterCodes = after.items
      .filter((item) => item.orderId === orderId)
      .map((item) => item.code);
    assert.equal(afterCodes.includes('stale_held_reservation'), false);
    assert.ok(afterCodes.includes('payment_order_state_mismatch'));
    assert.ok(afterCodes.includes('payment_amount_mismatch'));
  },
);
