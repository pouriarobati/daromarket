import { proxyCommerce } from '../../../src/commerce/proxy';

export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  return proxyCommerce(request, '/api/v1/storefront/cart');
}

export function POST(request: Request) {
  return proxyCommerce(request, '/api/v1/storefront/cart');
}
