import assert from 'node:assert/strict';
import test from 'node:test';
import { readCheckoutOrRecoveredOrder } from '../src/cart/checkout-loading.ts';

function fixture(replies: Array<{ status: number; body?: unknown }>): {
  request: typeof fetch;
  calls: Array<{ url: string; cache: RequestCache | undefined }>;
} {
  const calls: Array<{ url: string; cache: RequestCache | undefined }> = [];
  const request = ((url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: typeof url === 'string' ? url : url instanceof URL ? url.href : url.url,
      cache: init?.cache,
    });
    const response = replies.shift();
    assert.ok(response, 'unexpected request');
    return Promise.resolve(
      new Response(JSON.stringify(response.body ?? {}), {
        status: response.status,
        headers: { 'content-type': 'application/json' },
      }),
    );
  }) as typeof fetch;
  return { request, calls };
}

await test('open Checkout loads without an unnecessary 404 /result probe', async () => {
  const transport = fixture([{ status: 200, body: { id: 'owned-open-checkout' } }]);
  const loaded = await readCheckoutOrRecoveredOrder('owned-open-checkout', transport.request);
  assert.equal(loaded.kind, 'checkout');
  assert.deepEqual(transport.calls, [
    { url: '/api/checkout/owned-open-checkout/', cache: 'no-store' },
  ]);
});

await test('committed Order is recovered only after cart-bound Checkout becomes unavailable', async () => {
  const transport = fixture([
    { status: 404 },
    { status: 200, body: { id: 'order-1', orderNumber: 'ORD-001', paymentStatus: 'paid' } },
  ]);
  const loaded = await readCheckoutOrRecoveredOrder('attempt-1', transport.request);
  assert.equal(loaded.kind, 'recovered-order');
  if (loaded.kind === 'recovered-order') assert.equal(loaded.value.orderNumber, 'ORD-001');
  assert.deepEqual(transport.calls, [
    { url: '/api/checkout/attempt-1/', cache: 'no-store' },
    { url: '/api/checkout/attempt-1/result/', cache: 'no-store' },
  ]);
});

await test('missing or mismatched Checkout/Recovery proof does not disclose an Order', async () => {
  const transport = fixture([{ status: 404 }, { status: 404 }]);
  await assert.rejects(
    readCheckoutOrRecoveredOrder('not-owned', transport.request),
    /checkout-not-found/,
  );
});

await test('a temporary Checkout failure is not silently treated as a committed Order', async () => {
  const transport = fixture([{ status: 503 }]);
  await assert.rejects(readCheckoutOrRecoveredOrder('attempt-1', transport.request), /checkout/);
  assert.equal(transport.calls.length, 1);
});

await test('a recovery service failure surfaces as an error rather than false success', async () => {
  const transport = fixture([{ status: 404 }, { status: 503 }]);
  await assert.rejects(
    readCheckoutOrRecoveredOrder('attempt-1', transport.request),
    /order-recovery/,
  );
});

await test('invalid path data is always encoded as a single route parameter', async () => {
  const transport = fixture([{ status: 200 }]);
  await readCheckoutOrRecoveredOrder('id/with?segments', transport.request);
  assert.equal(transport.calls[0]?.url, '/api/checkout/id%2Fwith%3Fsegments/');
});
