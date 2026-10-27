/**
 * Separate network ceilings by storefront domain and request safety.
 *
 * A single public.network bucket made high-volume reads and telemetry consume
 * the same allowance as a buyer's Cart and Checkout. The budgets below are
 * independently bounded, never keyed by a spoofable User-Agent, and preserve
 * a conservative fallback for unrecognized operations.
 *
 * These are network-level abuse guards, not per-customer quotas. Reverse
 * proxies must be explicitly trusted/configured and shared-IP load tests must
 * pass before Production; otherwise request.ip can represent the Next server.
 */
const publicDiscoveryReads = new Set([
  'storefront.route',
  'storefront.home',
  'storefront.navigation',
  'storefront.collection',
  'storefront.catalog.categories',
  'storefront.content.article.get',
  'storefront.content.article.list',
  'storefront.content.sitemap',
  'storefront.seo.sitemap.summary',
  'storefront.seo.sitemap.routes',
  'storefront.product',
  'storefront.product.reviews',
  'storefront.category',
  'storefront.brand',
]);

const isolatedFamilies: Readonly<Record<string, string>> = {
  cart: 'cart',
  checkout: 'checkout',
  shipping: 'shipping',
  geo: 'geo',
  customer: 'customer',
  wishlist: 'wishlist',
  search: 'search',
  'back-in-stock': 'back-in-stock',
  'customer-review': 'customer-review',
  analytics: 'analytics',
  rum: 'rum',
  errors: 'errors',
};

export function publicTrafficRateLimitPolicy(
  method: string,
  operationId: string,
): {
  scope: string;
  maximum: number;
} {
  if (method === 'GET' && publicDiscoveryReads.has(operationId)) {
    return { scope: 'public.discovery.network', maximum: 12_000 };
  }
  if (method === 'GET' && operationId === 'storefront.feature-flags.evaluate') {
    return { scope: 'public.presentation.network', maximum: 12_000 };
  }

  const [namespace, family] = operationId.split('.');
  const isolatedScope = namespace === 'storefront' && family ? isolatedFamilies[family] : undefined;
  if (isolatedScope) {
    const read = method === 'GET';
    return {
      scope: 'public.' + isolatedScope + (read ? '.read.network' : '.write.network'),
      maximum: read ? 12_000 : 3_000,
    };
  }

  return { scope: 'public.network', maximum: 3_000 };
}
