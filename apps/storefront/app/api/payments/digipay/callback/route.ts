import { loadStorefrontConfig } from '../../../../../src/config/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const config = loadStorefrontConfig();
  const contentType = request.headers.get('content-type') ?? '';
  if (!/^application\/(x-www-form-urlencoded|json)\b/i.test(contentType))
    return new Response('Invalid callback', { status: 415 });
  const contentLength = Number(request.headers.get('content-length') ?? '0');
  if (contentLength > 8192) return new Response('Too large', { status: 413 });
  const body = await request.text();
  if (body.length > 8192) return new Response('Too large', { status: 413 });
  let response: Response;
  try {
    response = await fetch(config.apiOrigin + '/api/v1/payments/digipay/callback', {
      method: 'POST',
      headers: { 'content-type': contentType, accept: 'application/json' },
      body,
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    return new Response('Payment verification unavailable', { status: 503 });
  }
  if (!response.ok) return new Response('Payment pending', { status: 503 });
  const result: unknown = await response.json().catch(() => null);
  if (
    !result ||
    typeof result !== 'object' ||
    !('checkoutId' in result) ||
    typeof result.checkoutId !== 'string' ||
    !/^[0-9a-f-]{36}$/i.test(result.checkoutId)
  )
    return new Response('Payment session not found', { status: 404 });
  const status = 'status' in result && result.status === 'paid' ? 'paid' : 'pending';
  const url = new URL(
    '/checkout/' + encodeURIComponent(result.checkoutId) + '?payment=' + status,
    config.publicOrigin,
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
