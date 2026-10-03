import type { components } from '@daromarket/api-client';

type S = components['schemas'];

let snapshot: S['CartView'] | null = null;
let loaded = false;
let revision = 0;
let pending: Promise<void> | undefined;
const listeners = new Set<() => void>();
export const cartSnapshot = () => snapshot;
export const serverCartSnapshot = () => null;
export function subscribeCart(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function publishCart(cart: S['CartView'] | null) {
  revision++;
  snapshot = cart;
  loaded = true;
  for (const listener of listeners) listener();
}
export function loadCartSnapshot(refresh = false): Promise<void> {
  if (pending) return pending;
  if (loaded && !refresh) return Promise.resolve();
  const requestedRevision = revision;
  pending = fetch('/api/cart/', { cache: 'no-store' })
    .then(async (response) => {
      if (response.status === 404) {
        if (revision === requestedRevision) publishCart(null);
        return;
      }
      const cart = await parse<S['CartView']>(response);
      if (revision === requestedRevision) publishCart(cart);
    })
    .finally(() => {
      pending = undefined;
    });
  return pending;
}

async function parseCart(response: Response): Promise<S['CartView']> {
  const cart = await parse<S['CartView']>(response);
  publishCart(cart);
  return cart;
}

export class StorefrontCommerceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

async function parse<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const code =
      body && typeof body === 'object' && 'code' in body && typeof body.code === 'string'
        ? body.code
        : 'ServiceUnavailable';
    throw new StorefrontCommerceError(response.status, code);
  }
  return body as T;
}

export async function ensureCart(): Promise<{ cart: S['CartView']; version: string }> {
  const response = await fetch('/api/cart/', {
    method: 'POST',
    headers: { 'idempotency-key': crypto.randomUUID() + crypto.randomUUID() },
  });
  const cart = await parseCart(response);
  return { cart, version: response.headers.get('etag')?.replace(/^"v|"$/g, '') ?? cart.version };
}

export async function readCart(): Promise<{ cart: S['CartView']; version: string }> {
  const response = await fetch('/api/cart/', { cache: 'no-store' });
  if (response.status === 404) return ensureCart();
  const cart = await parseCart(response);
  return { cart, version: response.headers.get('etag')?.replace(/^"v|"$/g, '') ?? cart.version };
}

export async function addSku(skuId: string): Promise<S['CartView']> {
  const { version } = await ensureCart();
  const response = await fetch('/api/cart/items/', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'if-match': '"v' + version + '"',
      'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
    },
    body: JSON.stringify({ skuId, quantity: 1 }),
  });
  return parseCart(response);
}
export async function setQuantity(
  itemId: string,
  quantity: number,
  version: string,
): Promise<S['CartView']> {
  const response = await fetch('/api/cart/items/' + encodeURIComponent(itemId) + '/', {
    method: 'PATCH',
    headers: {
      'content-type': 'application/json',
      'if-match': '"v' + version + '"',
      'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
    },
    body: JSON.stringify({ quantity }),
  });
  return parseCart(response);
}

export async function removeItem(itemId: string, version: string): Promise<S['CartView']> {
  const response = await fetch('/api/cart/items/' + encodeURIComponent(itemId) + '/', {
    method: 'DELETE',
    headers: {
      'if-match': '"v' + version + '"',
      'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
    },
  });
  return parseCart(response);
}
