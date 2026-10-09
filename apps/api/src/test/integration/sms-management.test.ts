import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { DomainError } from '../../foundation/domain-error.js';
import {
  listTemplates,
  history,
  deliveries,
  updateTemplate,
  publishTemplate,
  toggleTemplate,
  otpProviderTemplate,
} from '../../modules/notification/sms-management.js';

await test(
  'SMS templates enforce optimistic locking, publication, history and default-off state',
  { timeout: 15000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const rollback = new Error('rollback template test changes');
    const actor = {
      principalId: null,
      serviceCode: 'sms-integration-test',
      requestId: randomUUID(),
      operationId: randomUUID(),
    };
    try {
      await assert.rejects(
        database.db.transaction().execute(async (tx) => {
          const baseline = await listTemplates(tx);
          assert.equal(baseline.items.length, 6);
          const item = baseline.items.find((x) => x.eventKey === 'order_created');
          assert.ok(item);
          assert.equal(item.channel, 'transactional');
          assert.equal(item.enabled, false);
          const saved = await updateTemplate(tx, actor, 'order_created', item.version, {
            body: 'سفارش {order_number} ثبت و آماده پردازش شد.',
            providerTemplate: null,
            reason: 'تست ساخت و ذخیره متن',
          });
          assert.equal(Number(saved.version), Number(item.version) + 1);
          assert.equal(saved.enabled, false);
          assert.deepEqual(saved.publishedBody, item.publishedBody);
          await assert.rejects(
            updateTemplate(tx, actor, 'order_created', item.version, {
              body: 'سفارش {order_number} ثبت شد.',
              providerTemplate: null,
              reason: 'نسخه قدیمی',
            }),
            DomainError,
          );
          const published = await publishTemplate(
            tx,
            actor,
            'order_created',
            saved.version,
            {
              reason: 'تأیید انتشار نسخه تست',
            },
            true,
          );
          assert.equal(published.enabled, true);
          assert.equal(published.publishedBody, saved.draftBody);
          const disabled = await toggleTemplate(tx, actor, 'order_created', published.version, {
            enabled: false,
            reason: 'غیرفعال کردن تست',
          });
          assert.equal(disabled.enabled, false);
          const timeline = await history(tx, 'order_created');
          assert.equal(timeline.items.length, 3);
          assert.deepEqual(
            timeline.items.map((x) => x.action),
            ['toggle', 'publish', 'save'],
          );
          const otp = baseline.items.find((x) => x.eventKey === 'customer_login');
          assert.ok(otp);
          await assert.rejects(
            publishTemplate(
              tx,
              actor,
              'customer_login',
              otp.version,
              {
                reason: 'عدم تأیید Kavenegar',
              },
              false,
            ),
            DomainError,
          );
          assert.equal(await otpProviderTemplate(tx), null);
          assert.deepEqual((await deliveries(tx)).items.length, 0);
          throw rollback;
        }),
        rollback,
      );
    } finally {
      await database.close();
    }
  },
);
