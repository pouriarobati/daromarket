import { proxyCommerce } from '../../../../../src/commerce/proxy';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return proxyCommerce(request, '/api/v1/storefront/payments/zibal/availability');
}
