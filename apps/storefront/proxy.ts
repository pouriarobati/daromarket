import { NextRequest, NextResponse } from 'next/server';
import { loadStorefrontConfig } from './src/config/server';
import { buildStorefrontCsp } from './src/security/csp';

export function proxy(request: NextRequest) {
  const config = loadStorefrontConfig();
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildStorefrontCsp(
    nonce,
    config.environment as 'development' | 'test' | 'production',
    config.mediaOrigin,
  );
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  if (!config.indexable) response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
