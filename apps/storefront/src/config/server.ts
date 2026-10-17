export function storefrontMetadataBase(
  env: Readonly<Record<string, string | undefined>> = process.env,
): URL {
  const origin = env['DARO_PUBLIC_ORIGIN'] ?? 'https://daromarket.com';
  const url = new URL(origin);
  if (url.origin !== origin || !['http:', 'https:'].includes(url.protocol))
    throw new Error('Invalid DARO_PUBLIC_ORIGIN');
  return url;
}

export function loadStorefrontRelease(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string {
  const release = env['DARO_RELEASE'] ?? 'local';
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(release)) throw new Error('Invalid DARO_RELEASE');
  return release;
}

export function loadStorefrontFeatures(
  env: Readonly<Record<string, string | undefined>> = process.env,
) {
  const cartQuantityControls = env['DARO_STOREFRONT_CART_QUANTITY_CONTROLS'] ?? 'true';
  if (!['true', 'false'].includes(cartQuantityControls))
    throw new Error('Invalid DARO_STOREFRONT_CART_QUANTITY_CONTROLS');
  return Object.freeze({ cartQuantityControls: cartQuantityControls === 'true' });
}

export function isLocalPaymentStorefront(config: {
  environment: string;
  publicOrigin: string;
}): boolean {
  return (
    config.environment === 'development' &&
    ['localhost', '127.0.0.1'].includes(new URL(config.publicOrigin).hostname)
  );
}

export function loadStorefrontConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
) {
  const environment =
    env['DARO_ENV'] ?? (env['NODE_ENV'] === 'production' ? 'production' : 'development');
  if (!['development', 'test', 'production'].includes(environment))
    throw new Error('Invalid DARO_ENV');
  // Browser-visible API requests by default in local development; SSR remains mandatory in production.
  const renderMode =
    env['DARO_STOREFRONT_RENDER_MODE'] ?? (environment === 'development' ? 'client' : 'server');
  if (
    !['server', 'client'].includes(renderMode) ||
    (environment === 'production' && renderMode !== 'server')
  )
    throw new Error('Invalid DARO_STOREFRONT_RENDER_MODE');
  const indexing =
    env['DARO_STOREFRONT_INDEXABLE'] ?? (environment === 'production' ? 'true' : 'false');
  if (!['true', 'false'].includes(indexing)) throw new Error('Invalid DARO_STOREFRONT_INDEXABLE');
  const indexable = environment === 'production' && indexing === 'true';
  const features = loadStorefrontFeatures(env);
  const release = loadStorefrontRelease(env);
  const origin =
    env['DARO_API_ORIGIN'] ?? (environment === 'production' ? undefined : 'http://127.0.0.1:3100');
  if (!origin) throw new Error('DARO_API_ORIGIN is required');
  const url = new URL(origin);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error('Invalid DARO_API_ORIGIN');
  const publicOrigin =
    env['DARO_PUBLIC_ORIGIN'] ??
    (environment === 'production' ? undefined : 'http://localhost:3000');
  if (!publicOrigin) throw new Error('DARO_PUBLIC_ORIGIN is required');
  const publicUrl = new URL(publicOrigin);
  if (publicUrl.origin !== publicOrigin || !['https:', 'http:'].includes(publicUrl.protocol))
    throw new Error('Invalid DARO_PUBLIC_ORIGIN');
  const mediaOrigin =
    env['DARO_MEDIA_ORIGIN'] ?? (environment === 'production' ? undefined : url.origin);
  if (!mediaOrigin) throw new Error('DARO_MEDIA_ORIGIN is required');
  const mediaUrl = new URL(mediaOrigin);
  if (mediaUrl.origin !== mediaOrigin || !['https:', 'http:'].includes(mediaUrl.protocol))
    throw new Error('Invalid DARO_MEDIA_ORIGIN');
  return Object.freeze({
    environment,
    release,
    renderMode,
    indexable,
    apiOrigin: url.origin,
    publicOrigin,
    mediaOrigin,
    features,
  });
}
