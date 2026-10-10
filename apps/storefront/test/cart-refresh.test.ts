import test from 'node:test';
import assert from 'node:assert/strict';
import type { components } from '@daromarket/api-client';
import { cartStateSnapshot, publishCart, refreshCartState } from '../src/cart/state.js';

await test('cart reads coalesce without creation and cannot overwrite newer mutations', async () => {
  const original = globalThis.fetch;
  let resolveRead!: (response: Response) => void;
  let requests = 0;
  globalThis.fetch = (_url, options) => {
    requests++;
    assert.equal(options?.method, undefined);
    return new Promise<Response>((resolve) => {
      resolveRead = resolve;
    });
  };
  const cart: components['schemas']['CartView'] = {
    id: 'cart',
    version: '2',
    state: 'active',
    items: [],
    subtotalIrr: '0',
    minimumOrderSubtotalIrr: '0',
    quoteFingerprint: 'snapshot',
    issues: [],
    evaluatedAt: new Date().toISOString(),
  };
  try {
    const first = refreshCartState();
    const second = refreshCartState();
    assert.equal(requests, 1);
    publishCart(cart);
    resolveRead(new Response(null, { status: 404 }));
    await Promise.all([first, second]);
    assert.equal(cartStateSnapshot().cart, cart);
    globalThis.fetch = () => Promise.resolve(new Response(null, { status: 404 }));
    await refreshCartState();
    assert.equal(cartStateSnapshot().cart, null);
  } finally {
    globalThis.fetch = original;
    publishCart(null);
  }
});

await test('stale checkout quote revalidation publishes the new authoritative cart without replaying a mutation', async () => {
  const original = globalThis.fetch;
  const makeCart = (version: string, subtotalIrr: string): components['schemas']['CartView'] => ({
    id: 'checkout-cart',
    version,
    state: 'active',
    items: [],
    subtotalIrr,
    minimumOrderSubtotalIrr: '0',
    quoteFingerprint: 'quote-' + version,
    issues: [],
    evaluatedAt: new Date().toISOString(),
  });
  const stale = makeCart('4', '100000');
  const refreshed = makeCart('5', '120000');
  let readRequests = 0;
  publishCart(stale);
  globalThis.fetch = (url, options) => {
    assert.equal(url, '/api/cart/');
    assert.equal(options?.cache, 'no-store');
    assert.equal(options?.method, undefined);
    readRequests++;
    return Promise.resolve(Response.json(refreshed));
  };
  try {
    const latest = await refreshCartState();
    assert.deepEqual(latest, refreshed);
    assert.equal(cartStateSnapshot().cart, latest);
    assert.equal(readRequests, 1);
  } finally {
    globalThis.fetch = original;
    publishCart(null);
  }
});
