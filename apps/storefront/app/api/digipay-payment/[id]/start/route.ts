import { proxyCommerce } from '../../../../../src/commerce/proxy';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response('Not Found', { status: 404 });
  return proxyCommerce(request, '/api/v1/payments/digipay/' + encodeURIComponent(id) + '/start');
}
