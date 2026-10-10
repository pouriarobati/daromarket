import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ZibalPaymentProvider,
  classifyZibalVerification,
  verifyZibalAmount,
} from '../../modules/payment/zibal.js';
import { signedZibalCallbackToken, validateZibalCallbackToken } from '../../http/zibal-routes.js';

void test('Zibal payment request uses canonical IRR and fixed HTTPS provider, no user-controlled gateway host', async () => {
  const captured: { url: string; config: RequestInit }[] = [];
  const transport: typeof fetch = (input, init) => {
    captured.push({
      url: typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
      config: init ?? {},
    });
    return Promise.resolve(
      new Response(JSON.stringify({ result: 100, trackId: 123456789 }), { status: 200 }),
    );
  };
  const provider = new ZibalPaymentProvider('merchant-test', transport, 1000);
  const result = await provider.start({
    attemptId: '00000000-0000-4000-8000-000000000001',
    orderId: '00000000-0000-4000-8000-000000000002',
    amountIrr: '800000',
    callbackUrl: 'https://daromarket.com/api/payments/zibal/callback?attemptId=1',
  });
  assert.equal(result.providerReference, '123456789');
  assert.equal(result.redirectUrl, 'https://gateway.zibal.ir/start/123456789');
  assert.equal(captured[0]?.url, 'https://gateway.zibal.ir/v1/request');
  assert.deepEqual(JSON.parse(captured[0]?.config.body as string), {
    merchant: 'merchant-test',
    amount: 800000,
    callbackUrl: 'https://daromarket.com/api/payments/zibal/callback?attemptId=1',
    description: 'سفارش دارومارکت 00000000-0000-4000-8000-000000000002',
  });
  assert.equal(captured[0]?.config.redirect, 'error');
  assert.equal(captured[0]?.config.cache, 'no-store');
});
void test('successful Zibal verify still requires server-side matching amount and allowed transaction status', async () => {
  const transport: typeof fetch = () =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          result: 100,
          status: 1,
          amount: 90000,
          refNumber: 555,
        }),
      ),
    );
  const provider = new ZibalPaymentProvider('merchant-test', transport);
  const verified = await provider.verifyTrackId('123456789', '90000');
  assert.equal(verified.outcome, 'captured');
  assert.equal(verified.eventId, 'zibal:captured:123456789');
  assert.match(verified.payloadHash, /^[a-f0-9]{64}$/);
  assert.throws(
    () =>
      classifyZibalVerification({ result: 100, status: 1, amount: 89999 }, '123456789', '90000'),
    /ZibalPaymentAmountMismatch/,
  );
  assert.throws(
    () =>
      classifyZibalVerification({ result: 100, status: 9, amount: 90000 }, '123456789', '90000'),
    /ZibalUnexpectedTransactionStatus/,
  );
  assert.throws(
    () =>
      classifyZibalVerification(
        { result: 100, status: 1, amount: 90000, trackId: 777 },
        '123456789',
        '90000',
      ),
    /ZibalVerifiedTrackIdMismatch/,
  );
});
void test('payment not yet verified is never treated as captured based on callback query', () => {
  assert.equal(
    classifyZibalVerification({ result: 202 }, '123456789', '100000').outcome,
    'pending',
  );
  assert.throws(
    () => classifyZibalVerification({ result: 104 }, '123456789', '100000'),
    /ZibalVerificationRejected/,
  );
  assert.throws(() => verifyZibalAmount('100001', '100000'), /ZibalPaymentAmountMismatch/);
  assert.throws(() => verifyZibalAmount(12.5, '100000'), /ZibalInvalidVerifiedAmount/);
});
void test('tampering with merchant gateway response or unsafe amount fails closed', async () => {
  const provider = new ZibalPaymentProvider('merchant-test', () =>
    Promise.resolve(new Response(JSON.stringify({ result: 100, trackId: 'javascript:alert(1)' }))),
  );
  await assert.rejects(
    provider.start({
      attemptId: 'a',
      orderId: 'b',
      amountIrr: '120000',
      callbackUrl: 'https://daromarket.com/api/payments/zibal/callback',
    }),
    /ZibalInvalidTrackId/,
  );
  await assert.rejects(
    provider.start({
      attemptId: 'a',
      orderId: 'b',
      amountIrr: '12.50',
      callbackUrl: 'https://daromarket.com/api/payments/zibal/callback',
    }),
    /InvalidPaymentAmountIRR/,
  );
  await assert.rejects(
    provider.start({
      attemptId: 'a',
      orderId: 'b',
      amountIrr: '120000',
      callbackUrl: 'http://daromarket.com/api/payments/zibal/callback',
    }),
    /ZibalCallbackUrlInvalid/,
  );
});
void test('unknown provider request outcome, refunds and raw callbacks cannot move payment state', async () => {
  const gateway = new ZibalPaymentProvider('merchant-test', () =>
    Promise.reject(new Error('timeout')),
  );
  await assert.rejects(
    gateway.start({
      attemptId: 'a',
      orderId: 'b',
      amountIrr: '300000',
      callbackUrl: 'https://daromarket.com/api/payments/zibal/callback',
    }),
    /timeout/,
  );
  await assert.rejects(
    gateway.refund({
      refundId: 'a',
      paymentId: 'b',
      providerReference: '12',
      amountIrr: '300000',
      callbackUrl: 'https://daromarket.com/api',
    }),
    /ZibalRefundContractNotApproved/,
  );
  await assert.rejects(
    gateway.verifyCallback({}, new Uint8Array()),
    /ZibalCallbackRequiresStoredAttemptAndServerSideVerification/,
  );
});
void test('callback HMAC binds one specific attempt and rejects forged tokens', () => {
  const key = Buffer.alloc(32, 42);
  const attempt = '00000000-0000-4000-8000-000000000001';
  const another = '00000000-0000-4000-8000-000000000002';
  const token = signedZibalCallbackToken(key, attempt);
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal(validateZibalCallbackToken(key, attempt, token), true);
  assert.equal(validateZibalCallbackToken(key, another, token), false);
  assert.equal(validateZibalCallbackToken(key, attempt, 'a'.repeat(64)), false);
  assert.equal(validateZibalCallbackToken(key, attempt, 'invalid'), false);
});
