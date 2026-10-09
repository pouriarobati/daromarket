import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { enqueueSms, queueControlledTestSms } from '../../modules/notification/sms-outbox.js';
import { DomainError } from '../../foundation/domain-error.js';

await test(
  'SMS outbox is atomic, deduped, off by default, snapshots published version, allows only configured test recipient',
  { timeout: 15000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const rollback = new Error('rollback');
    try {
      await assert.rejects(
        database.db.transaction().execute(async (tx) => {
          const seed = await enqueueSms(tx, 'order_created', 'order', randomUUID());
          assert.equal(seed, null, 'draft/default-disabled templates may not enqueue');
          await sql`update sms_template set published_body='سفارش {order_number} ثبت شد',
     published_version=version,enabled=true where event_key='order_created'`.execute(tx);
          const source = randomUUID();
          const one = await enqueueSms(tx, 'order_created', 'order', source);
          const two = await enqueueSms(tx, 'order_created', 'order', source);
          assert.ok(one);
          assert.equal(two, null, 'dedupe must prevent duplicate send from replay');
          const row = (
            await sql<{
              body_snapshot: string;
              event_key: string;
              source_kind: string;
              provider_local_id: string;
              state: string;
              recipient_hint: string;
            }>`select body_snapshot,event_key,source_kind,provider_local_id::text,state,recipient_hint
      from sms_delivery_log where id=${one}`.execute(tx)
          ).rows[0];
          assert.ok(row);
          assert.equal(row.body_snapshot, 'سفارش {order_number} ثبت شد');
          assert.equal(row.state, 'pending');
          assert.equal(row.source_kind, 'order');
          assert.ok(/^[1-9][0-9]*$/.test(row.provider_local_id));
          assert.equal(row.recipient_hint, '••••');
          await assert.rejects(queueControlledTestSms(tx, config, 'order_created'), DomainError);
          const enabled = loadBackendConfig({
            ...process.env,
            DARO_SMS_PROVIDER: 'kavenegar',
            DARO_KAVENEGAR_API_KEY: 'synthetic-local-key',
            DARO_KAVENEGAR_OTP_TEMPLATE: 'DaroLogin',
            DARO_KAVENEGAR_SENDER: '100000000',
            DARO_SMS_OUTBOUND_ENABLED: 'true',
            DARO_SMS_TEST_RECIPIENT: '09123456789',
          });
          const testId = await queueControlledTestSms(tx, enabled, 'order_created');
          assert.ok(testId);
          const testRow = (
            await sql<{ source_kind: string; dedupe_key: string; recipient_hint: string }>`
    select source_kind,dedupe_key,recipient_hint from sms_delivery_log where id=${testId}
   `.execute(tx)
          ).rows[0];
          assert.equal(testRow?.source_kind, 'test');
          assert.equal(testRow.recipient_hint, '••••');
          assert.ok(!testRow.dedupe_key.includes('09123456789'));
          throw rollback;
        }),
        rollback,
      );
    } finally {
      await database.close();
    }
  },
);
