export function buildStorefrontCsp(
  nonce: string,
  environment: 'development' | 'test' | 'production',
  mediaOrigin: string,
): string {
  if (!/^[A-Za-z0-9+/=]+$/.test(nonce)) throw new Error('Invalid CSP nonce');
  const media = new URL(mediaOrigin).origin;
  const script = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    ...(environment === 'development' ? ["'unsafe-eval'"] : []),
  ].join(' ');
  const directives = [
    "default-src 'self'",
    `script-src ${script}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    `img-src 'self' blob: data: ${media} https://trustseal.enamad.ir`,
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
  ];
  if (environment === 'production') directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}
