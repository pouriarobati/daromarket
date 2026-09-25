import { NextRequest, NextResponse } from 'next/server';
import { legacyRedirectTarget } from './src/seo/legacyRedirect';

export function proxy(request: NextRequest) {
  const target = legacyRedirectTarget(request.nextUrl);
  if (!target) return NextResponse.next();

  const destination = new URL(target, request.url);
  return NextResponse.redirect(destination, 308);
}

export const config = {
  matcher: ['/((?!api/|_next/|favicon.ico).*)'],
};
