// Fixed route labels only: never record query text, IDs, contacts or addresses.
export function commerceStage(route: string, method: string): string | null {
  if (method === 'GET' && route === '/api/v1/storefront/search/products') return 'search';
  if (method !== 'POST') return null;
  const stages: Record<string, string> = {
    '/api/v1/storefront/auth/otp/request': 'otp_request',
    '/api/v1/storefront/auth/otp/verify': 'otp_verify',
    '/api/v1/storefront/cart/items': 'cart_add',
    '/api/v1/storefront/checkout': 'checkout_start',
    '/api/v1/storefront/checkout/:id/shipping-selection': 'shipping_select',
    '/api/v1/storefront/checkout/:id/order': 'order_create',
  };
  return stages[route] ?? null;
}
