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
