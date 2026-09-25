import { proxyCommerce } from '../../../../../src/commerce/proxy';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  return proxyCommerce(
    request,
    '/api/v1/storefront/checkout/' + encodeURIComponent(id) + '/shipping-selection',
  );
}
