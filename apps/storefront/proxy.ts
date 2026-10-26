import { NextRequest, NextResponse } from 'next/server';
import { loadStorefrontConfig } from './src/config/server';
import { buildStorefrontCsp } from './src/security/csp';
import { legacyRedirectTarget } from './src/seo/legacyRedirect';

const FEATURE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FEATURE_ANONYMOUS_TTL = 180 * 24 * 60 * 60;

function featureCookieNames(publicOrigin: string) {
  const secure = new URL(publicOrigin).protocol === 'https:';
  return {
    secure,
    session: secure ? '__Host-daromarket_ff_session' : 'daro_ff_session',
    anonymous: secure ? '__Host-daromarket_ff_anon' : 'daro_ff_anon',
  };
}

export function proxy(request: NextRequest) {
  const config = loadStorefrontConfig();
  const redirect = legacyRedirectTarget(request.nextUrl);
  if (redirect) return NextResponse.redirect(new URL(redirect, config.publicOrigin), 308);
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildStorefrontCsp(
    nonce,
    config.environment as 'development' | 'test' | 'production',
    config.mediaOrigin,
  );
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const names = featureCookieNames(config.publicOrigin);
  const existingSession = request.cookies.get(names.session)?.value;
  const existingAnonymous = request.cookies.get(names.anonymous)?.value;
  const sessionId =
    existingSession && FEATURE_UUID.test(existingSession) ? existingSession : crypto.randomUUID();
  const anonymousId =
    existingAnonymous && FEATURE_UUID.test(existingAnonymous)
      ? existingAnonymous
      : crypto.randomUUID();
  if (sessionId !== existingSession || anonymousId !== existingAnonymous) {
    const cookieHeader = request.headers.get('cookie') ?? '';
    const additions: string[] = [];
    if (sessionId !== existingSession) additions.push(names.session + '=' + sessionId);
    if (anonymousId !== existingAnonymous) additions.push(names.anonymous + '=' + anonymousId);
    requestHeaders.set('cookie', [cookieHeader, ...additions].filter(Boolean).join('; '));
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  if (sessionId !== existingSession)
    response.cookies.set(names.session, sessionId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: names.secure,
      path: '/',
    });
  if (anonymousId !== existingAnonymous)
    response.cookies.set(names.anonymous, anonymousId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: names.secure,
      path: '/',
      maxAge: FEATURE_ANONYMOUS_TTL,
    });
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
