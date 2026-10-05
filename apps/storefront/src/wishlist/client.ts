import type { components } from '@daromarket/api-client';

type Wishlist = components['schemas']['WishlistView'];

async function parse(response: Response): Promise<Wishlist> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(String(response.status));
  return body as Wishlist;
}

function mutationHeaders(): HeadersInit {
  return {
    'content-type': 'application/json',
    'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
  };
}

export async function readWishlist(): Promise<Wishlist> {
  return parse(await fetch('/api/wishlist/', { cache: 'no-store' }));
}

export async function addWishlistProduct(productId: string): Promise<Wishlist> {
  return parse(
    await fetch('/api/wishlist/items/', {
      method: 'POST',
      headers: mutationHeaders(),
      body: JSON.stringify({ productId }),
    }),
  );
}

export async function removeWishlistProduct(productId: string): Promise<Wishlist> {
  return parse(
    await fetch('/api/wishlist/items/' + encodeURIComponent(productId) + '/', {
      method: 'DELETE',
      headers: { 'idempotency-key': crypto.randomUUID() + crypto.randomUUID() },
    }),
  );
}
