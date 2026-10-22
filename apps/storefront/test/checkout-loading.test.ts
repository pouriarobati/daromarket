import assert from 'node:assert/strict';
import test from 'node:test';
import {
  readCheckoutOrRecoveredOrder,
  recoverCommittedOrder,
} from '../src/cart/checkout-loading.ts';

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

// Each reply is a status, or 'stall' for a request that only ends when its signal aborts.
function recoveryTransport(replies: Array<number | 'stall'>) {
  let calls = 0;
  const request = ((_url: RequestInfo | URL, init?: RequestInit) => {
    calls += 1;
    const reply = replies.shift();
    assert.ok(reply !== undefined, 'unexpected request');
    if (reply === 'stall')
      return new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        assert.ok(signal, 'recovery requests must be bounded');
        // AbortSignal.timeout does not keep Node alive; hold the loop until it fires.
        const alive = setTimeout(() => {}, 5_000);
        signal.addEventListener('abort', () => {
          clearTimeout(alive);
          reject(new Error('stalled request aborted'));
        });
      });
    return Promise.resolve(
      new Response(JSON.stringify({ id: 'order-1', orderNumber: 'ORD-001' }), { status: reply }),
    );
  }) as typeof fetch;
  return { request, calls: () => calls };
}
const fast = { timeoutMs: 20, retryDelaysMs: [1, 1] };

await test('a stalled recovery request times out and is retried until the Order is found', async () => {
  const transport = recoveryTransport(['stall', 200]);
  const recovered = await recoverCommittedOrder('attempt-1', transport.request, fast);
  assert.equal(recovered?.orderNumber, 'ORD-001');
  assert.equal(transport.calls(), 2);
});

await test('temporary recovery failures are retried a bounded number of times', async () => {
  const recovered = recoveryTransport([503, 'stall', 200]);
  assert.equal((await recoverCommittedOrder('attempt-1', recovered.request, fast))?.id, 'order-1');
  const exhausted = recoveryTransport([503, 'stall', 503]);
  await assert.rejects(
    recoverCommittedOrder('attempt-1', exhausted.request, fast),
    /order-recovery/,
  );
  assert.equal(exhausted.calls(), 3);
});

await test('recovery reports no committed Order on 404 without retrying', async () => {
  const transport = recoveryTransport([404]);
  assert.equal(await recoverCommittedOrder('attempt-1', transport.request, fast), null);
  assert.equal(transport.calls(), 1);
});
