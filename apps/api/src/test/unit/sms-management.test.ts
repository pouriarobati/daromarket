import test from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../../foundation/domain-error.js';
import {
  previewSms,
  tokens,
  validateSmsBody,
  smsEventFields,
} from '../../modules/notification/sms-management.js';
import {
  approvedMatches,
  listProviderTemplates,
  submitProviderOtpTemplate,
} from '../../modules/notification/kavenegar-templates.js';

const config = {
  provider: 'kavenegar' as const,
  apiKey: 'fake-secret-api-key',
  otpTemplate: 'daromarketlogin',
  timeoutMs: 2000,
};
const answer = (entries: unknown, metadata: unknown = { TotalPages: '1' }) =>
  new Response(JSON.stringify({ return: { status: 200 }, entries, metadata }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

await test('SMS templates reject unknown, missing, malformed and empty variables', () => {
  assert.deepEqual(tokens('سفارش {order_number} و {order_number} ثبت شد'), ['order_number']);
  validateSmsBody('order_created', 'سفارش {order_number} ثبت شد', null);
  validateSmsBody(
    'shipping_dispatched',
    'سفارش {order_number} با {shipping_provider} رسید. {tracking_code}',
    null,
  );
  for (const [event, body, provider] of [
    ['order_created', 'سفارش {random_code} ثبت شد', null],
    ['order_created', 'سفارش شما ثبت شد', null],
    ['order_created', 'سفارش {order_number} {{invalid}}', null],
    ['customer_login', 'کد ورود شما {otp}', null],
    ['customer_login', 'کد ورود شما {otp}', 'a_template'],
    ['customer_login', 'کد ورود شما {otp}', '$bad'],
  ] as const) {
    assert.throws(() => validateSmsBody(event, body, provider), DomainError);
  }
  assert.equal(
    previewSms('سفارش {order_number} ثبت شد', { order_number: 'DM-120' }),
    'سفارش DM-120 ثبت شد',
  );
  assert.deepEqual(Object.keys(smsEventFields), [
    'customer_login',
    'order_created',
    'payment_confirmed',
    'shipping_dispatched',
    'order_delivered',
    'back_in_stock',
  ]);
});

await test('Provider template list reads approval from Kavenegar, never local guesses', async () => {
  const calls: string[] = [];
  const mock: typeof fetch = (input, options) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    calls.push(url);
    assert.equal(options?.method, 'POST');
    assert.equal(new URL(url).hostname, 'api.kavenegar.com');
    assert.equal(new URL(url).pathname, '/v1/fake-secret-api-key/verify/templatelist.json');
    assert.ok(options?.body instanceof URLSearchParams);
    assert.equal(options.body.get('page'), '1');
    return Promise.resolve(
      answer([
        { id: 1, name: 'LoginV2', smsMessage: 'کد ورود %token', approvalStatus: 'Approved' },
        { id: 2, name: 'LoginV3', smsMessage: 'کد ورود %token', approvalStatus: 'PendingReview' },
      ]),
    );
  };
  const items = (await listProviderTemplates(config, mock)).items;
  assert.equal(calls.length, 1);
  assert.equal(items.length, 2);
  assert.equal(approvedMatches(items, 'LoginV2', 'کد ورود {otp}'), true);
  assert.equal(approvedMatches(items, 'LoginV3', 'کد ورود {otp}'), false);
  assert.equal(approvedMatches(items, 'LoginV2', 'کد شما {otp}'), false);
});

await test('Submitting an OTP template converts only approved placeholder convention', async () => {
  const mock: typeof fetch = (input, init) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(new URL(url).pathname, '/v1/fake-secret-api-key/verify/addtemplate.json');
    assert.ok(init?.body instanceof URLSearchParams);
    const form = init.body;
    assert.equal(form.get('name'), 'DaroLoginV3');
    assert.equal(form.get('sourceType'), '0');
    assert.equal(form.get('sendMethod'), '1');
    assert.equal(form.get('fallBackMethod'), '3');
    assert.equal(form.get('textMessage'), 'کد ورود شما %token است');
    return Promise.resolve(answer({ name: 'DaroLoginV3', templateid: '172' }));
  };
  await submitProviderOtpTemplate(config, 'DaroLoginV3', 'کد ورود شما {otp} است', mock);
  await assert.rejects(
    submitProviderOtpTemplate(
      { provider: 'disabled' },
      'Test',
      'hello',
    ),
    DomainError,
  );
});

await test('Provider errors and missing credentials fail closed', async () => {
  await assert.rejects(listProviderTemplates({ provider: 'disabled' }), DomainError);
  await assert.rejects(
    listProviderTemplates(config, () => Promise.reject(new Error('raw api URL and key'))),
    DomainError,
  );
  await assert.rejects(
    listProviderTemplates(config, () =>
      Promise.resolve(answer([{ name: 'Test', smsMessage: '%token', approvalStatus: 'Unknown' }])),
    ),
    DomainError,
  );
  await assert.rejects(submitProviderOtpTemplate(config, 'Bad_Name', 'کد ورود {otp}'), DomainError);
});
