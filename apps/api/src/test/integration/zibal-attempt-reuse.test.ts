import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { writeTransaction } from '../../foundation/transaction.js';
import { createAttempt } from '../../modules/payment/application.js';

test(
  'zibal checkout reuses one unpaid attempt across different idempotency keys, without creating a second payable trackId',
  { timeout: 20000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const db = database.db;
    const orderId = randomUUID();
    let paymentId: string | null = null;
    t.after(async () => {
      try {
        if (paymentId) {
          await sql`delete from payment_attempt where payment_id=${paymentId}`.execute(db);
          await sql`delete from payment where id=${paymentId}`.execute(db);
        }
        await sql`delete from commerce_order where id=${orderId}`.execute(db);
      } finally {
        await database.close();
      }
    });
    await sql`
  insert into commerce_order(id,order_number,status,payment_status,fulfillment_status,subtotal_irr,total_irr)
  values(${orderId},${'ZIBAL-' + orderId.replaceAll('-', '').slice(0, 12).toUpperCase()},
  'cancelled','unpaid','cancelled',120000,120000)
 `.execute(db);
    const first = await writeTransaction(db, (tx) =>
      createAttempt(tx, orderId, 'zibal', 'zibal-first-' + randomUUID()),
    );
    paymentId = first.paymentId;
    const second = await writeTransaction(db, (tx) =>
      createAttempt(tx, orderId, 'zibal', 'zibal-second-' + randomUUID()),
    );
    assert.equal(second.id, first.id);
    assert.equal(second.state, 'created');
    await sql`update payment_attempt set state='redirect_pending',provider_reference='123456789'
  where id=${first.id}`.execute(db);
    const resumed = await writeTransaction(db, (tx) =>
      createAttempt(tx, orderId, 'zibal', 'zibal-retry-' + randomUUID()),
    );
    assert.equal(resumed.id, first.id);
    assert.equal(resumed.providerReference, '123456789');
    assert.equal(resumed.state, 'redirect_pending');
    const count = (
      await sql<{ n: number }>`select count(*)::int n from payment_attempt
  where payment_id=${paymentId}`.execute(db)
    ).rows[0]?.n;
    assert.equal(count, 1);
  },
);
