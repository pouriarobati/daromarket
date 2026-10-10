import { loadStorefrontConfig } from '../config/server.ts';

const forwarded = ['etag', 'set-cookie', 'x-request-id', 'idempotency-replayed'] as const;

function sameOrigin(request: Request, publicOrigin: string): boolean {
  if (request.method === 'GET' || request.method === 'HEAD') return true;
  return request.headers.get('origin') === publicOrigin;
}

export async function proxyCommerce(
  request: Request,
  apiPath: string,
  transport: typeof fetch = fetch,
): Promise<Response> {
  const config = loadStorefrontConfig();
  if (!sameOrigin(request, config.publicOrigin))
    return new Response('Forbidden', { status: 403, headers: { 'cache-control': 'no-store' } });
  const upstream = new URL(apiPath, config.apiOrigin);
  const incoming = new URL(request.url);
  upstream.search = incoming.search;
  const headers = new Headers({ accept: 'application/json' });
  // Supplied by the private renderer's ingress; never expose the renderer directly.
  const network = request.headers.get('x-forwarded-for');
  if (network) headers.set('x-forwarded-for', network);
  headers.set('origin', config.publicOrigin);
  const cookie = request.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);
  const match = request.headers.get('if-match');
  if (match) headers.set('if-match', match);
  const idempotency =
    request.headers.get('idempotency-key') ?? crypto.randomUUID() + crypto.randomUUID();
  const mutation = request.method !== 'GET' && request.method !== 'HEAD';
  if (mutation) headers.set('idempotency-key', idempotency);
  const body = mutation ? await request.text() : undefined;
  const contentType = request.headers.get('content-type');
  if (body && contentType) headers.set('content-type', contentType);
  let result: Response;
  try {
    result = await transport(upstream, {
      method: request.method,
      headers,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]),
      ...(body ? { body } : {}),
    });
  } catch {
    return new Response(
      JSON.stringify({
        type: 'urn:daromarket:problem:ServiceUnavailable',
        title: 'Service unavailable',
        status: 503,
        code: 'ServiceUnavailable',
        detail: 'The upstream commerce service is unavailable.',
      }),
      {
        status: 503,
        headers: {
          'cache-control': 'no-store',
          'content-type': 'application/problem+json; charset=utf-8',
        },
      },
    );
  }
  const outputHeaders = new Headers();
  outputHeaders.set('content-type', result.headers.get('content-type') ?? 'application/json');
  outputHeaders.set('cache-control', 'no-store');
  for (const name of forwarded) {
    if (name === 'set-cookie') continue;
    const value = result.headers.get(name);
    if (value) outputHeaders.set(name, value);
  }
  if (
    apiPath === '/api/v1/storefront/payments/zibal/callback' &&
    result.status >= 300 &&
    result.status < 400
  ) {
    const destination = result.headers.get('location');
    if (!destination) return new Response('Invalid payment redirect', { status: 502 });
    const url = new URL(destination, config.publicOrigin);
    if (url.origin !== config.publicOrigin || !/^\/checkout\/[0-9a-f-]{36}$/.test(url.pathname))
      return new Response('Invalid payment redirect', { status: 502 });
    outputHeaders.set('location', url.toString());
  }
  for (const cookie of result.headers.getSetCookie()) outputHeaders.append('set-cookie', cookie);
  return new Response(result.body, {
    status: result.status,
    headers: outputHeaders,
  });
}
