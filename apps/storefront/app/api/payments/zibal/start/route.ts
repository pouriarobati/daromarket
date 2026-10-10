import { proxyCommerce } from '../../../../../src/commerce/proxy';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return proxyCommerce(request, '/api/v1/storefront/payments/zibal/start');
}
