import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBackendConfig, ConfigurationError } from '../../config/environment.js';
import {
  sendTransactionalSms,
  lookupTransactionalSmsByLocalId,
  SmsDeliveryError,
} from '../../modules/notification/kavenegar.js';

const sms = {
  provider: 'kavenegar' as const,
  apiKey: 'fake-secret-key',
  otpTemplate: 'ValidTemplate',
  sender: '100000000',
  timeoutMs: 1200,
};
const response = (status: number, code: number) =>
  new Response(
    JSON.stringify({ return: { status: 200 }, entries: [{ messageid: 729, status: code }] }),
    { status },
  );
await test('SMS Send uses localid once as correlation and excludes it from logged result', async () => {
  let calls = 0;
  const transport: typeof fetch = (url, init) => {
    calls++;
    const path = new URL(typeof url === 'string' ? url : url instanceof URL ? url.href : url.url)
      .pathname;
    assert.equal(path, '/v1/fake-secret-key/sms/send.json');
    assert.ok(init?.body instanceof URLSearchParams);
    assert.equal(init.body.get('localid'), '12345');
    assert.equal(init.body.get('receptor'), '09123456789');
    assert.equal(init.body.get('message'), 'سفارش ثبت شد');
    return Promise.resolve(response(200, 1));
  };
  assert.equal(
    await sendTransactionalSms(sms, '09123456789', 'سفارش ثبت شد', transport, '12345'),
    '729',
  );
  assert.equal(calls, 1);
  await assert.rejects(
    sendTransactionalSms(sms, '09123456789', 'hello', transport, 'bad'),
    SmsDeliveryError,
  );
  assert.equal(calls, 1);
});
await test('StatusLocalMessageId reconciles delivery without re-sending', async () => {
  let calls = 0;
  const transport =
    (code: number): typeof fetch =>
    (url, init) => {
      calls++;
      const path = new URL(typeof url === 'string' ? url : url instanceof URL ? url.href : url.url)
        .pathname;
      assert.equal(path, '/v1/fake-secret-key/sms/statuslocalmessageid.json');
      assert.equal(init?.method, 'POST');
      assert.ok(init.body instanceof URLSearchParams);
      assert.equal(init.body.get('localid'), '12345');
      return Promise.resolve(response(200, code));
    };
  for (const [code, wanted] of [
    [10, 'delivered'],
    [11, 'failed'],
    [1, 'pending'],
  ] as const) {
    assert.equal(await lookupTransactionalSmsByLocalId(sms, '12345', transport(code)), wanted);
  }
  assert.equal(calls, 3);
  await assert.rejects(lookupTransactionalSmsByLocalId(sms, '0', transport(10)), SmsDeliveryError);
});
await test('SMS outbound rollout is disabled by default and needs a provider but accepts omitted sender', () => {
  const env = {
    DARO_ENV: 'development',
    DARO_DB_URL: 'postgresql://u:password@localhost/daromarket',
    DARO_DB_TLS: 'disable',
    DARO_S3_ENDPOINT: 'http://127.0.0.1:3900',
    DARO_S3_REGION: 'local',
    DARO_S3_BUCKET: 'daromarket-media',
    DARO_S3_ACCESS_KEY: 'x',
    DARO_S3_SECRET_KEY: 'y',
  };
  assert.equal(loadBackendConfig(env).smsOutbound.enabled, false);
  assert.throws(
    () => loadBackendConfig({ ...env, DARO_SMS_OUTBOUND_ENABLED: 'true' }),
    ConfigurationError,
  );
  assert.throws(
    () => loadBackendConfig({ ...env, DARO_SMS_TEST_RECIPIENT: '099' }),
    ConfigurationError,
  );
  const configured = loadBackendConfig({
    ...env,
    DARO_SMS_PROVIDER: 'kavenegar',
    DARO_KAVENEGAR_API_KEY: 'synthetic-key',
    DARO_KAVENEGAR_OTP_TEMPLATE: 'ValidTemplate',
    DARO_SMS_OUTBOUND_ENABLED: 'true',
    DARO_SMS_TEST_RECIPIENT: '09123456789',
  });
  assert.equal(configured.smsOutbound.enabled, true);
  assert.equal(configured.sms.provider, 'kavenegar');
  assert.equal('sender' in configured.sms, false);
  assert.equal(configured.smsOutbound.testRecipient, '09123456789');
  assert.equal(configured.smsOutbound.dailyCap, 100);
});
