import test from 'node:test';
import assert from 'node:assert/strict';
import { ZibalGateway, ZibalPaymentError } from './zibal.js';

const uuid = 'a2c741a2-51fd-4e2b-81c2-60df8fe857ef';
function provider(payload: unknown) {
  const requests: Array<{ url: string; body: Record<string, unknown> }> = [];
  const fetchImpl: typeof fetch = (url, init) => {
    if (typeof init?.body !== 'string') throw new Error('Expected JSON body');
    const parsed: unknown = JSON.parse(init.body);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      throw new Error('Expected JSON object');
    const endpoint = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url;
    requests.push({ url: endpoint, body: parsed as Record<string, unknown> });
    return Promise.resolve(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
  };
  return { gateway: new ZibalGateway({ merchant: 'testMerchant', fetchImpl }), requests };
}
await test('start sends IRR integer and trusted callback to pinned provider endpoint', async () => {
  const { gateway, requests } = provider({
    result: 100,
    trackId: 123456789012,
    message: 'success',
  });
  const result = await gateway.request({
    amountIrr: '250000',
    callbackUrl: 'https://daromarket.com/payments/zibal/callback',
    orderId: uuid,
  });
  assert.equal(result.providerReference, '123456789012');
  assert.equal(result.redirectUrl, 'https://gateway.zibal.ir/start/123456789012');
  assert.equal(requests[0]?.url, 'https://gateway.zibal.ir/v1/request');
  assert.equal(requests[0]?.body.amount, 250000);
  assert.equal(requests[0]?.body.merchant, 'testMerchant');
  assert.equal(requests[0]?.body.orderId, uuid);
});
await test('verify independently checks provider status and the exact expected IRR amount', async () => {
  const { gateway, requests } = provider({ result: 100, status: 1, amount: 250000 });
  const outcome = await gateway.verify({
    providerReference: '123456789012',
    expectedAmountIrr: '250000',
  });
  assert.equal(outcome.outcome, 'captured');
  assert.equal(outcome.providerEventId, 'zibal-verified:123456789012');
  assert.match(outcome.payloadHash, /^[a-f0-9]{64}$/);
  assert.equal(requests[0]?.url, 'https://gateway.zibal.ir/v1/verify');
  assert.equal(requests[0]?.body.trackId, 123456789012);
});
await test('provider rejection, amount mismatch and missing payment are never captured', async () => {
  for (const payload of [
    { result: 202, status: 2, amount: 250000 },
    { result: 100, status: 0, amount: 250000 },
    { result: 100, status: 1, amount: 250001 },
    { result: 100, status: 1, amount: null },
  ]) {
    const { gateway } = provider(payload);
    await assert.rejects(
      gateway.verify({ providerReference: '123456789012', expectedAmountIrr: '250000' }),
      ZibalPaymentError,
    );
  }
});
await test('rejects malformed or unsafe payment initiation parameters', async () => {
  const { gateway, requests } = provider({ result: 100, trackId: 123456789012 });
  for (const amountIrr of ['0', '-1', '1.5', '01000', '9007199254740992']) {
    await assert.rejects(
      gateway.request({
        amountIrr,
        callbackUrl: 'https://daromarket.com/callback',
        orderId: uuid,
      }),
      ZibalPaymentError,
    );
  }
  await assert.rejects(
    gateway.request({
      amountIrr: '100000',
      callbackUrl: 'http://localhost:3000/callback',
      orderId: uuid,
    }),
    ZibalPaymentError,
  );
  assert.equal(requests.length, 0);
});
await test('provider request may be HTTP 200 but result !=100 is a failure', async () => {
  const { gateway } = provider({ result: 103, message: 'authentication error' });
  await assert.rejects(
    gateway.request({
      amountIrr: '250000',
      callbackUrl: 'https://daromarket.com/callback',
      orderId: uuid,
    }),
    /ProviderRequestRejected/,
  );
});

await test('previously verified Zibal response remains safe only with matching settled amount', async () => {
  const previouslyVerified = provider({ result: 201, status: 1, amount: 250000 });
  const original = provider({ result: 100, status: 1, amount: 250000 });
  const request = { providerReference: '123456789012', expectedAmountIrr: '250000' };
  const first = await original.gateway.verify(request);
  const again = await previouslyVerified.gateway.verify(request);
  assert.equal(again.providerEventId, first.providerEventId);
  assert.equal(again.payloadHash, first.payloadHash);
  await assert.rejects(
    provider({ result: 201, status: 1, amount: null }).gateway.verify(request),
    ZibalPaymentError,
  );
  await assert.rejects(
    provider({ result: 201, status: 2, amount: 250000 }).gateway.verify(request),
    ZibalPaymentError,
  );
});
