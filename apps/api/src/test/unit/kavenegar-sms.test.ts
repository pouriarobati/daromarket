import test from 'node:test';
import assert from 'node:assert/strict';
import { loadBackendConfig, ConfigurationError } from '../../config/environment.js';
import {
  sendKavenegarOtp,
  sendTransactionalSms,
  SmsDeliveryError,
} from '../../modules/notification/kavenegar.js';

const settings = {
  provider: 'kavenegar' as const,
  apiKey: 'a-secret-example-key',
  otpTemplate: 'daromarketlogin',
  sender: '100000000',
  timeoutMs: 2500,
};
const persianMessage =
  '\u0633\u0641\u0627\u0631\u0634 \u0634\u0645\u0627 \u0627\u0631\u0633\u0627\u0644 \u0634\u062f';
const response = (
  status = 200,
  body: unknown = {
    return: { status: 200, message: 'accepted' },
    entries: [{ messageid: 527, status: 1 }],
  },
) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function urlString(url: RequestInfo | URL): string {
  return typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
}
function postedFields(init?: RequestInit): URLSearchParams {
  if (!(init?.body instanceof URLSearchParams)) throw new Error('Expected form encoded body');
  return init.body;
}

await test('Kavenegar Verify/Lookup uses POST and an approved template key (no sender)', async () => {
  let called = 0;
  const transport: typeof fetch = (url, init) => {
    called++;
    assert.equal(new URL(urlString(url)).hostname, 'api.kavenegar.com');
    assert.equal(new URL(urlString(url)).pathname, '/v1/a-secret-example-key/verify/lookup.json');
    assert.equal(init?.method, 'POST');
    assert.equal(init?.redirect, 'error');
    assert.equal(
      (init?.headers as Record<string, string>)['content-type'],
      'application/x-www-form-urlencoded',
    );
    const body = postedFields(init);
    assert.equal(body.get('receptor'), '09123456789');
    assert.equal(body.get('token'), '083127');
    assert.equal(body.get('template'), 'daromarketlogin');
    assert.equal(body.get('type'), 'sms');
    assert.equal(body.has('sender'), false);
    return Promise.resolve(response());
  };
  assert.equal(await sendKavenegarOtp(settings, '+989123456789', '083127', transport), '527');
  assert.equal(called, 1);
});

await test('Kavenegar Send uses registered sender and URL-encoded Persian content', async () => {
  const transport: typeof fetch = (url, init) => {
    assert.match(urlString(url), /\/sms\/send\.json$/);
    const body = postedFields(init);
    assert.equal(body.get('sender'), '100000000');
    assert.equal(body.get('message'), persianMessage);
    assert.equal(body.get('receptor'), '09123456789');
    return Promise.resolve(response(200, { return: { status: 200 }, entries: { messageid: 788 } }));
  };
  assert.equal(
    await sendTransactionalSms(settings, '09123456789', persianMessage, transport),
    '788',
  );
});

await test('SMS Send omits optional sender and uses provider default line', async () => {
  const withoutSender = {
    provider: 'kavenegar' as const,
    apiKey: settings.apiKey,
    otpTemplate: settings.otpTemplate,
    timeoutMs: settings.timeoutMs,
  };
  const transport: typeof fetch = (_url, init) => {
    const body = postedFields(init);
    assert.equal(body.has('sender'), false);
    assert.equal(body.get('receptor'), '09123456789');
    return Promise.resolve(response());
  };
  assert.equal(await sendTransactionalSms(withoutSender, '09123456789', 'Hello', transport), '527');
  assert.equal(await sendKavenegarOtp(withoutSender, '09123456789', '123456', transport), '527');
});

await test('Provider failures are rejected without leaking credentials or OTP', async () => {
  const failures: (typeof fetch)[] = [
    () =>
      Promise.resolve(
        response(200, { return: { status: 424, message: 'bad template' }, entries: null }),
      ),
    () => Promise.resolve(response(200, { return: { status: 200 }, entries: null })),
    () =>
      Promise.resolve(
        response(200, { return: { status: 200 }, entries: [{ messageid: 729, status: 14 }] }),
      ),
    () => Promise.reject(new Error('transport details include password')),
    () => Promise.resolve(response(500, { return: { status: 418 }, entries: null })),
  ];
  for (const transport of failures) {
    await assert.rejects(
      sendKavenegarOtp(settings, '09123456789', '083127', transport),
      (error: unknown) => {
        assert.ok(error instanceof SmsDeliveryError);
        assert.doesNotMatch(error.message, /secret|083127|password/);
        return true;
      },
    );
  }
  await assert.rejects(
    sendKavenegarOtp(settings, '09123456789', 'x', () => {
      throw new Error('should not call');
    }),
    /InvalidInput/,
  );
  await assert.rejects(
    sendKavenegarOtp({ provider: 'disabled' }, '09123456789', '083127'),
    /NotConfigured/,
  );
  await assert.rejects(
    sendTransactionalSms({ provider: 'disabled' }, '09123456789', 'hello'),
    /NotConfigured/,
  );
});

const base = {
  DARO_ENV: 'development',
  DARO_DB_URL: 'postgresql://user:password@localhost/daromarket',
  DARO_DB_TLS: 'disable',
  DARO_S3_ENDPOINT: 'http://127.0.0.1:3900',
  DARO_S3_REGION: 'local',
  DARO_S3_BUCKET: 'daromarket-media',
  DARO_S3_ACCESS_KEY: 'access',
  DARO_S3_SECRET_KEY: 'secret',
};
await test('OTP configuration is explicit, fail closed and preserves development mode', () => {
  const dev = loadBackendConfig(base);
  assert.equal(dev.customerOtp.mode, 'development');
  assert.equal(dev.sms.provider, 'disabled');
  const active = loadBackendConfig({
    ...base,
    DARO_SMS_PROVIDER: 'kavenegar',
    DARO_KAVENEGAR_API_KEY: 'synthetic-api-key',
    DARO_KAVENEGAR_OTP_TEMPLATE: 'daromarketlogin',
    DARO_KAVENEGAR_SENDER: '100000000',
  });
  assert.equal(active.customerOtp.mode, 'kavenegar');
  assert.equal(active.sms.provider, 'kavenegar');
  for (const overrides of [
    { DARO_KAVENEGAR_API_KEY: undefined },
    { DARO_KAVENEGAR_OTP_TEMPLATE: undefined },
    { DARO_KAVENEGAR_OTP_TEMPLATE: 'template with spaces' },
    { DARO_CUSTOMER_OTP_WEBHOOK_TOKEN: 'some-webhook-token' },
  ]) {
    assert.throws(
      () =>
        loadBackendConfig({
          ...base,
          DARO_SMS_PROVIDER: 'kavenegar',
          DARO_KAVENEGAR_API_KEY: 'synthetic-api-key',
          DARO_KAVENEGAR_OTP_TEMPLATE: 'daromarketlogin',
          ...overrides,
        }),
      ConfigurationError,
    );
  }
  assert.throws(
    () => loadBackendConfig({ ...base, DARO_SMS_PROVIDER: 'invalid' }),
    ConfigurationError,
  );
});
