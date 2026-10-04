import { headers } from 'next/headers';
import { createCommerceClient } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../config/server.ts';

// Keep the request's network identity on SSR reads as well as browser proxy calls.
export async function serverCommerceClient() {
  const incoming = await headers();
  const network = incoming.get('x-forwarded-for');
  const cookie = incoming.get('cookie');
  return createCommerceClient(loadStorefrontConfig().apiOrigin, async (input, init) => {
    const forwarded = new Headers(init?.headers);
    if (network) forwarded.set('x-forwarded-for', network);
    if (cookie) forwarded.set('cookie', cookie);
    return fetch(input, { ...init, headers: forwarded });
  });
}
