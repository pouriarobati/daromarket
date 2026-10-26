/**
 * A separate bounded budget for anonymous, read-only discovery endpoints.
 *
 * SSR fan-out previously spent the shared public.network allowance for every
 * product/article crawl, starving Cart and Checkout for the entire network.
 * This policy never trusts a User-Agent or forwarded header: only exact API
 * operation IDs with GET qualify, and all requests remain rate-limited.
 */
const publicDiscoveryReads = new Set([
  'storefront.resolveRoute',
  'storefront.route',
  'storefront.homePage',
  'storefront.navigation',
  'storefront.ownerFacts',
  'storefront.categoryDirectory',
  'storefront.catalog.categories',
  'storefront.categoryPage',
  'storefront.brandPage',
  'storefront.productPage',
  'storefront.collectionPage',
  'storefront.content.article.get',
  'storefront.content.article.list',
  'storefront.seo.sitemap.summary',
  'storefront.seo.sitemap.routes',
  'storefront.searchPage',
]);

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
  return { scope: 'public.network', maximum: 3_000 };
}
