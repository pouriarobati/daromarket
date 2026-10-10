import { proxyCommerce } from '../../../../../src/commerce/proxy';
import { loadStorefrontConfig } from '../../../../../src/config/server';

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const response = await proxyCommerce(request, '/api/v1/payments/zibal/callback');
  if (!response.ok)
    return new Response('Payment verification pending', {
      status: 503,
      headers: { 'cache-control': 'no-store' },
    });
  const outcome = (await response.json().catch(() => null)) as {
    checkoutId?: unknown;
    status?: unknown;
  } | null;
  const id = outcome?.checkoutId;
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id))
    return new Response('Payment session not found', {
      status: 404,
      headers: { 'cache-control': 'no-store' },
    });
  const status = outcome?.status === 'paid' ? 'paid' : 'pending';
  const url = new URL(
    '/checkout/' + encodeURIComponent(id) + '?payment=' + status,
    loadStorefrontConfig().publicOrigin,
  );
  return new Response(null, {
    status: 303,
    headers: {
      location: url.toString(),
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
    },
  });
}
