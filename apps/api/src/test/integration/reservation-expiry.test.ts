import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import {
  loadBackendConfig,
  readDatabaseConfig,
  assertTestDatabase,
} from '../../config/environment.js';
import { loadSecurityConfig } from '../../config/security.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { provisionReferences } from '../../workflows/provision.js';
import { processExpiredReservations } from '../../modules/inventory/reservations.js';

await test(
  'worker expiry releases only due held reservations, restores reserved stock and is idempotent',
  { timeout: 30_000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const security = loadSecurityConfig();
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);
    const fixtureConfig = readDatabaseConfig(process.env, true);
    assertTestDatabase(fixtureConfig, config.environment, true);
    const fixtureDatabase = createDatabase(fixtureConfig, logger);
    const db = database.db;
    const fixtureDb = fixtureDatabase.db;
    await provisionReferences(db, security.publicOrigin);

    const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
    const productId = randomUUID();
    const skuId = randomUUID();
    const accountId = randomUUID();
    // due: held and past expiry; future: held and not yet due; settled: already released.
    const cases = {
      due: { quantity: 2, state: 'held', expiresIn: '-1 minute' },
      future: { quantity: 3, state: 'held', expiresIn: '15 minutes' },
      settled: { quantity: 4, state: 'released', expiresIn: '-1 minute' },
    } as const;
    const rows = Object.fromEntries(
      Object.keys(cases).map((key) => [
        key,
        {
          cartId: randomUUID(),
          attemptId: randomUUID(),
          orderId: randomUUID(),
          reservationId: randomUUID(),
          lineId: randomUUID(),
          tokenHex: randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', ''),
        },
      ]),
    ) as Record<
      keyof typeof cases,
      {
        cartId: string;
        attemptId: string;
        orderId: string;
        reservationId: string;
        lineId: string;
        tokenHex: string;
      }
    >;
    const all = Object.values(rows);
    const orderIds = all.map((row) => row.orderId);
    const reservationIds = all.map((row) => row.reservationId);

    async function account() {
      return (
        await sql<{ on_hand: string; reserved: string }>`
          select on_hand::text,reserved::text from inventory_account where id=${accountId}
        `.execute(db)
      ).rows[0]!;
    }
    async function states() {
      return Object.fromEntries(
        (
          await sql<{ id: string; state: string; order_status: string }>`
            select r.id,r.state,o.status order_status
            from inventory_reservation r join commerce_order o on o.id=r.order_id
            where r.id in (${sql.join(reservationIds)})
          `.execute(db)
        ).rows.map((row) => [row.id, { state: row.state, order: row.order_status }]),
      );
    }
    async function releaseMovements() {
      return (
        await sql<{ source_reference: string; reserved_delta: string }>`
          select source_reference,reserved_delta::text from inventory_movement
          where account_id=${accountId} and reason_code='reservation_release'
        `.execute(fixtureDb)
      ).rows;
    }

    try {
      const stockLocationId = (
        await sql<{
          id: string;
        }>`select id from stock_location where status='active' limit 1`.execute(fixtureDb)
      ).rows[0]?.id;
      assert.ok(stockLocationId);
      await sql`
        insert into product(
          id,title,status,sale_eligibility_status,active,
          created_by_service_code,updated_by_service_code
        ) values(
          ${productId},${'Reservation expiry ' + suffix},'published','approved',true,
          'integration','integration'
        )
      `.execute(fixtureDb);
      await sql`
        insert into sku(
          id,product_id,option_signature,code,status,
          created_by_service_code,updated_by_service_code
        ) values(
          ${skuId},${productId},'',${'EXPIRY-' + suffix},'enabled','integration','integration'
        )
      `.execute(fixtureDb);
      // Only held reservations count toward reserved stock: due (2) + future (3).
      await sql`
        insert into inventory_account(id,sku_id,stock_location_id,on_hand,reserved)
        values(${accountId},${skuId},${stockLocationId},10,5)
      `.execute(fixtureDb);

      for (const key of Object.keys(cases) as (keyof typeof cases)[]) {
        const row = rows[key];
        const spec = cases[key];
        await sql`
          insert into cart(id,state,anonymous_token_hash)
          values(${row.cartId},'active',decode(${row.tokenHex},'hex'))
        `.execute(fixtureDb);
        await sql`
          insert into checkout_attempt(
            id,cart_id,cart_version,state,guest_phone,province,city,address_line1
          ) values(
            ${row.attemptId},${row.cartId},1,'open','09000000000','Tehran','Tehran','Test address'
          )
        `.execute(fixtureDb);
        await sql`
          insert into commerce_order(
            id,order_number,status,payment_status,fulfillment_status,
            subtotal_irr,discount_irr,shipping_irr,tax_irr,total_irr,checkout_attempt_id
          ) values(
            ${row.orderId},${('EXP-' + key + '-' + suffix).toUpperCase()},'pending','unpaid',
            'unfulfilled',100000,0,0,0,100000,${row.attemptId}
          )
        `.execute(fixtureDb);
        await sql`
          update checkout_attempt set state='order_created',order_id=${row.orderId}
          where id=${row.attemptId}
        `.execute(fixtureDb);
        await sql`
          insert into inventory_reservation(
            id,checkout_attempt_id,order_id,state,expires_at,created_at,updated_at
          ) values(
            ${row.reservationId},${row.attemptId},${row.orderId},${spec.state},
            now()+${spec.expiresIn}::interval,now()-interval '30 minutes',now()-interval '30 minutes'
          )
        `.execute(fixtureDb);
        await sql`
          insert into inventory_reservation_line(id,reservation_id,account_id,sku_id,quantity)
          values(${row.lineId},${row.reservationId},${accountId},${skuId},${spec.quantity})
        `.execute(fixtureDb);
        await sql`
          update commerce_order set reservation_id=${row.reservationId} where id=${row.orderId}
        `.execute(fixtureDb);
      }

      assert.ok((await processExpiredReservations(db)) >= 1);

      assert.deepEqual(await states(), {
        [rows.due.reservationId]: { state: 'expired', order: 'cancelled' },
        [rows.future.reservationId]: { state: 'held', order: 'pending' },
        [rows.settled.reservationId]: { state: 'released', order: 'pending' },
      });
      assert.deepEqual(await account(), { on_hand: '10', reserved: '3' });
      assert.deepEqual(await releaseMovements(), [
        { source_reference: rows.due.reservationId, reserved_delta: '-2' },
      ]);

      // A second worker pass must not release the same reservation twice.
      await processExpiredReservations(db);
      assert.deepEqual(await account(), { on_hand: '10', reserved: '3' });
      assert.equal((await releaseMovements()).length, 1);
    } finally {
      await sql`delete from inventory_movement where account_id=${accountId}`.execute(fixtureDb);
      await sql`
        delete from admin_notification where resource_type='Order' and resource_id in (${sql.join(orderIds)})
      `.execute(fixtureDb);
      await sql`delete from order_status_history where order_id in (${sql.join(orderIds)})`.execute(
        fixtureDb,
      );
      await sql`
        update commerce_order set reservation_id=null where id in (${sql.join(orderIds)})
      `.execute(fixtureDb);
      await sql`delete from inventory_reservation where id in (${sql.join(reservationIds)})`.execute(
        fixtureDb,
      );
      await sql`
        update checkout_attempt set state='abandoned',order_id=null
        where id in (${sql.join(all.map((row) => row.attemptId))})
      `.execute(fixtureDb);
      await sql`delete from commerce_order where id in (${sql.join(orderIds)})`.execute(fixtureDb);
      await sql`
        delete from checkout_attempt where id in (${sql.join(all.map((row) => row.attemptId))})
      `.execute(fixtureDb);
      await sql`delete from cart where id in (${sql.join(all.map((row) => row.cartId))})`.execute(
        fixtureDb,
      );
      await sql`delete from inventory_account where id=${accountId}`.execute(fixtureDb);
      await sql`delete from sku where id=${skuId}`.execute(fixtureDb);
      await sql`delete from product where id=${productId}`.execute(fixtureDb);
      await fixtureDatabase.close();
      await database.close();
    }
  },
);
