import type { components } from '@daromarket/api-client';

type S = components['schemas'];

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
  const cart = await parse<S['CartView']>(response);
  return { cart, version: response.headers.get('etag')?.replace(/^"v|"$/g, '') ?? cart.version };
}

export async function readCartIfPresent(): Promise<S['CartView'] | null> {
  const response = await fetch('/api/cart/', { cache: 'no-store' });
  if (response.status === 404) return null;
  return parse<S['CartView']>(response);
}

export async function readCart(): Promise<{ cart: S['CartView']; version: string }> {
  const response = await fetch('/api/cart/', { cache: 'no-store' });
  if (response.status === 404) return ensureCart();
  const cart = await parse<S['CartView']>(response);
  return { cart, version: response.headers.get('etag')?.replace(/^"v|"$/g, '') ?? cart.version };
}

export async function addSku(skuId: string, currentVersion?: string): Promise<S['CartView']> {
  const version = currentVersion ?? (await ensureCart()).version;
  const response = await fetch('/api/cart/items/', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'if-match': '"v' + version + '"',
      'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
    },
    body: JSON.stringify({ skuId, quantity: 1 }),
  });
  return parse<S['CartView']>(response);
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
  return parse<S['CartView']>(response);
}

export async function removeItem(itemId: string, version: string): Promise<S['CartView']> {
  const response = await fetch('/api/cart/items/' + encodeURIComponent(itemId) + '/', {
    method: 'DELETE',
    headers: {
      'if-match': '"v' + version + '"',
      'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
    },
  });
  return parse<S['CartView']>(response);
}
