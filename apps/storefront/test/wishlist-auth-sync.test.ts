import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hydrateWishlistState,
  invalidateWishlistState,
  toggleWishlistProduct,
} from '../src/wishlist/state.js';

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function wishlistResponse(ids: string[]): Response {
  return new Response(
    JSON.stringify({
      version: '2',
      items: ids.map((id) => ({ id })),
      evaluatedAt: '2026-10-24T00:00:00.000Z',
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

await test('guest, authenticated and signed-out wishlists do not share cached membership', async () => {
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];
  let owner: 'guest' | 'customer' | 'signed-out' = 'guest';
  globalThis.fetch = async (input, init) => {
    await Promise.resolve(); // Simulate an asynchronous network response.
    const url = requestUrl(input);
    const method = init?.method ?? 'GET';
    requests.push(method + ' ' + url);
    if (url === '/api/wishlist/') {
      return wishlistResponse(
        owner === 'guest' ? ['guest-only'] : owner === 'customer' ? ['guest-only', 'saved'] : [],
      );
    }
    if (method === 'DELETE') return wishlistResponse(['guest-only']);
    if (method === 'POST') return wishlistResponse(['saved']);
    throw new Error('Unexpected request ' + method + ' ' + url);
  };
  try {
    invalidateWishlistState();
    await hydrateWishlistState();
    owner = 'customer';
    invalidateWishlistState();
    await hydrateWishlistState();
    await toggleWishlistProduct('saved');
    assert.ok(requests.includes('DELETE /api/wishlist/items/saved/'));

    owner = 'signed-out';
    invalidateWishlistState();
    await hydrateWishlistState();
    await toggleWishlistProduct('saved');
    assert.ok(requests.includes('POST /api/wishlist/items/'));
    assert.equal(requests.filter((entry) => entry === 'GET /api/wishlist/').length, 3);
  } finally {
    invalidateWishlistState();
    globalThis.fetch = originalFetch;
  }
});

await test('a guest read finishing after login cannot overwrite the customer wishlist', async () => {
  const originalFetch = globalThis.fetch;
  let completeGuestRead: ((response: Response) => void) | undefined;
  let reads = 0;
  const methods: string[] = [];
  globalThis.fetch = async (input, init) => {
    const url = requestUrl(input);
    if (url === '/api/wishlist/') {
      reads += 1;
      if (reads === 1)
        return new Promise<Response>((resolve) => {
          completeGuestRead = resolve;
        });
      return wishlistResponse(['customer-item']);
    }
    methods.push(init?.method ?? 'GET');
    return wishlistResponse([]);
  };
  try {
    invalidateWishlistState();
    const staleRead = hydrateWishlistState();
    assert.ok(completeGuestRead);
    invalidateWishlistState();
    await hydrateWishlistState();
    completeGuestRead(wishlistResponse(['guest-item']));
    await staleRead;
    await toggleWishlistProduct('customer-item');
    assert.deepEqual(methods, ['DELETE']);
  } finally {
    invalidateWishlistState();
    globalThis.fetch = originalFetch;
  }
});

await test('a guest mutation finishing after logout/login cannot replace the next identity', async () => {
  const originalFetch = globalThis.fetch;
  let completeGuestMutation: ((response: Response) => void) | undefined;
  let owner: 'guest' | 'customer' = 'guest';
  const methods: string[] = [];
  globalThis.fetch = async (input, init) => {
    if (requestUrl(input) === '/api/wishlist/')
      return wishlistResponse(owner === 'guest' ? [] : ['customer-item']);
    const method = init?.method ?? 'GET';
    methods.push(method);
    if (owner === 'guest' && method === 'POST')
      return new Promise<Response>((resolve) => {
        completeGuestMutation = resolve;
      });
    return wishlistResponse([]);
  };
  try {
    invalidateWishlistState();
    await hydrateWishlistState();
    const pending = toggleWishlistProduct('guest-item');
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.ok(completeGuestMutation);
    owner = 'customer';
    invalidateWishlistState();
    await hydrateWishlistState();
    // The next customer must not wait for the guest's network request to finish.
    await toggleWishlistProduct('customer-item');
    completeGuestMutation(wishlistResponse(['guest-item']));
    await pending;
    assert.deepEqual(methods, ['POST', 'DELETE']);
  } finally {
    invalidateWishlistState();
    globalThis.fetch = originalFetch;
  }
});

await test('a queued guest click never mutates the next authenticated customer', async () => {
  const originalFetch = globalThis.fetch;
  let completeFirstMutation: ((response: Response) => void) | undefined;
  let owner: 'guest' | 'customer' = 'guest';
  const methods: string[] = [];
  globalThis.fetch = async (input, init) => {
    if (requestUrl(input) === '/api/wishlist/')
      return wishlistResponse(owner === 'guest' ? [] : ['customer-item']);
    const method = init?.method ?? 'GET';
    methods.push(method);
    if (method === 'POST' && !completeFirstMutation)
      return new Promise<Response>((resolve) => {
        completeFirstMutation = resolve;
      });
    return wishlistResponse([]);
  };
  try {
    invalidateWishlistState();
    await hydrateWishlistState();
    const first = toggleWishlistProduct('guest-first');
    const queued = toggleWishlistProduct('guest-queued');
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.ok(completeFirstMutation);
    owner = 'customer';
    invalidateWishlistState();
    await hydrateWishlistState();
    completeFirstMutation(wishlistResponse(['guest-first']));
    await first;
    assert.equal(await queued, null, 'a queued action is canceled after the identity changes');
    assert.deepEqual(methods, ['POST']);
  } finally {
    invalidateWishlistState();
    globalThis.fetch = originalFetch;
  }
});
