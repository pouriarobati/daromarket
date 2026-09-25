const SUPPORTED_PRODUCT_SEARCH_KEYS = new Set(['s', 'post_type', 'orderby']);

function normalizedPath(pathname: string): string {
  if (pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname : pathname + '/';
}

function legacyPage(pathname: string): number | null {
  const match = /^\/page\/([1-9][0-9]*)\/$/.exec(normalizedPath(pathname));
  return match ? Number(match[1]) : null;
}

function supportedProductSearch(url: URL): boolean {
  if (url.searchParams.get('post_type') !== 'product') return false;
  if (!url.searchParams.has('s')) return false;
  for (const key of url.searchParams.keys())
    if (!SUPPORTED_PRODUCT_SEARCH_KEYS.has(key)) return false;
  const orderby = url.searchParams.get('orderby');
  return orderby === null || orderby === 'price' || orderby === 'price-desc';
}

export function legacyRedirectTarget(url: URL): string | null {
  const pathname = normalizedPath(url.pathname);

  if (pathname === '/my-account/') return '/account/';
  if (pathname === '/my-account/orders/') return '/account/#orders';

  const page = legacyPage(pathname);
  const searchPath = pathname === '/' || pathname === '/shop/' || page !== null;
  if (!searchPath || !supportedProductSearch(url)) return null;

  const target = new URLSearchParams();
  const query = url.searchParams.get('s') ?? '';
  if (query) target.set('q', query);

  const orderby = url.searchParams.get('orderby');
  if (orderby === 'price') target.set('sort', 'priceAsc');
  if (orderby === 'price-desc') target.set('sort', 'priceDesc');
  if (page && page > 1) target.set('page', String(page));

  const value = target.toString();
  return value ? '/search/?' + value : '/search/';
}
