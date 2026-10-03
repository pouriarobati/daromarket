import test from 'node:test';
import assert from 'node:assert/strict';
import type { components } from '@daromarket/api-client';
import {
  cartSnapshot,
  loadCartSnapshot,
  publishCart,
  subscribeCart,
  setQuantity,
} from '../src/cart/client.js';

await test('cart readers coalesce without creating carts and stale reads cannot overwrite a mutation', async () => {
  const original = globalThis.fetch;
  let resolveRead!: (response: Response) => void;
  let requests = 0;
  globalThis.fetch = async (_url, options) => {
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
  let notifications = 0;
  const unsubscribe = subscribeCart(() => {
    notifications++;
  });
  try {
    const first = loadCartSnapshot(true);
    const second = loadCartSnapshot(true);
    assert.equal(requests, 1);
    publishCart(cart);
    resolveRead(new Response(null, { status: 404 }));
    await Promise.all([first, second]);
    assert.equal(cartSnapshot(), cart);
    assert.equal(notifications, 1);
    globalThis.fetch = () => Promise.resolve(Response.json({ ...cart, version: '3' }));
    await setQuantity('line', 2, '2');
    assert.equal(cartSnapshot()?.version, '3');
    globalThis.fetch = () => Promise.resolve(new Response(null, { status: 404 }));
    await loadCartSnapshot(true);
    assert.equal(cartSnapshot(), null);
  } finally {
    unsubscribe();
    globalThis.fetch = original;
    publishCart(null);
  }
});
