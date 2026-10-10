import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ZibalPaymentProvider,
  ZibalProviderError,
  assertZibalIrrAmount,
  assertZibalTrackId,
} from '../../modules/payment/zibal.js';

const callback =
  'https://api.daromarket.com/api/v1/payments/zibal/callback?checkoutId=abc&paymentAttempt=def';
const request = {
  attemptId: '00000000-0000-4000-8000-000000000001',
  orderId: '00000000-0000-4000-8000-000000000002',
  amountIrr: '159000',
  callbackUrl: callback,
};
function mock(body: Record<string, unknown>, status = 200): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;
}
test('Zibal requests exact IRR amount and trusted HTTPS endpoint without callback data deciding payment', async () => {
  let url = '',
    payload: Record<string, unknown> = {};
  const transport = (async (input: RequestInfo | URL, init?: RequestInit) => {
    url = String(input);
    payload = JSON.parse(String(init?.body)) as Record<string, unknown>;
    assert.equal(init?.method, 'POST');
    assert.equal(init?.cache, 'no-store');
    assert.equal(init?.redirect, 'error');
    return Response.json({ result: 100, trackId: 1533727744287 });
  }) as typeof fetch;
  const provider = new ZibalPaymentProvider({ merchant: 'examplemerchant' }, transport);
  const value = await provider.start(request);
  assert.equal(url, 'https://gateway.zibal.ir/v1/request');
  assert.equal(payload.amount, 159000);
  assert.equal(payload.merchant, 'examplemerchant');
  assert.equal(payload.callbackUrl, callback);
  assert.equal(value.redirectUrl, 'https://gateway.zibal.ir/start/1533727744287');
  assert.equal(value.providerReference, '1533727744287');
});
test('verification is server-to-server; exact amount and successful result/status are both mandatory', async () => {
  const provider = new ZibalPaymentProvider(
    { merchant: 'merchant' },
    mock({
      result: 100,
      status: 1,
      amount: 159000,
      refNumber: 654321,
    }),
  );
  const event = await provider.verifyPayment({
    trackId: '1533727744287',
    expectedAmountIrr: '159000',
  });
  assert.equal(event.externalEventId, 'zibal:verified:1533727744287');
  assert.equal(event.outcome, 'captured');
  assert.equal(event.providerReference, '1533727744287');
  assert.match(event.payloadHash, /^[a-f0-9]{64}$/);
  await assert.rejects(provider.verifyCallback({}, new Uint8Array()), {
    code: 'server_side_reconciliation_required',
  });
});
test('provider fails closed on amount mismatch, unverified, unknown response and fake receipt', async () => {
  for (const [body, error] of [
    [{ result: 100, status: 1, amount: 159001 }, 'amount_mismatch'],
    [{ result: 100, status: 2, amount: 159000 }, 'not_verified'],
    [{ result: 202, status: 1, amount: 159000 }, 'not_verified'],
    [{ result: 100, amount: 159000 }, 'not_verified'],
    [
      { result: 100, status: 1, amount: 159000, refNumber: 'fake-number' },
      'invalid_receipt_reference',
    ],
  ] as const) {
    const provider = new ZibalPaymentProvider({ merchant: 'merchant' }, mock(body));
    await assert.rejects(
      provider.verifyPayment({ trackId: '12345', expectedAmountIrr: '159000' }),
      (e: unknown) => e instanceof ZibalProviderError && e.code === error,
    );
  }
});
test('start rejects gateway errors, invalid amount, callback and malformed track', async () => {
  const failed = new ZibalPaymentProvider(
    { merchant: 'merchant' },
    mock({ result: 103, message: 'invalid' }),
  );
  await assert.rejects(failed.start(request), { code: 'request_rejected' });
  const wrong = new ZibalPaymentProvider(
    { merchant: 'merchant' },
    mock({ result: 100, trackId: 'bad' }),
  );
  await assert.rejects(wrong.start(request), { code: 'invalid_track_id' });
  const badHttp = new ZibalPaymentProvider({ merchant: 'merchant' }, mock({}, 502));
  await assert.rejects(badHttp.start(request), { code: 'gateway_http_error' });
  await assert.rejects(failed.start({ ...request, amountIrr: '105.1' }), {
    code: 'invalid_amount',
  });
  await assert.rejects(failed.start({ ...request, callbackUrl: 'http://localhost/callback' }), {
    code: 'invalid_callback_url',
  });
});
test('provider cannot refund via undocumented API or invoke unsafe callback capture', async () => {
  const provider = new ZibalPaymentProvider({ merchant: 'merchant' });
  await assert.rejects(provider.refund(), { code: 'refund_not_supported_by_verified_api' });
  await assert.rejects(provider.verifyRefundCallback(), {
    code: 'refund_not_supported_by_verified_api',
  });
});
test('inputs reject overflow, invalid URLs and surprise source identifiers', () => {
  assert.equal(assertZibalTrackId(123), '123');
  assert.equal(assertZibalIrrAmount('1000'), 1000);
  assert.throws(() => assertZibalTrackId('0'), { code: 'invalid_track_id' });
  assert.throws(() => assertZibalIrrAmount('00010'), { code: 'invalid_amount' });
  assert.throws(() => assertZibalIrrAmount('9007199254740992'), {
    code: 'amount_exceeds_safe_integer',
  });
  assert.throws(() => new ZibalPaymentProvider({ merchant: '' }), {
    code: 'merchant_not_configured',
  });
  assert.throws(
    () => new ZibalPaymentProvider({ merchant: 'merchant', gatewayOrigin: 'http://evil.test' }),
    { code: 'invalid_gateway_origin' },
  );
});
