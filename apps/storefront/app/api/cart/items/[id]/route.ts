import { proxyCommerce } from '../../../../../src/commerce/proxy';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const { id } = await context.params;
  return proxyCommerce(request, '/api/v1/storefront/cart/items/' + encodeURIComponent(id));
}

export async function DELETE(request: Request, context: Context) {
  const { id } = await context.params;
  return proxyCommerce(request, '/api/v1/storefront/cart/items/' + encodeURIComponent(id));
}
