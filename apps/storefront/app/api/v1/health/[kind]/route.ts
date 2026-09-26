import { proxyCommerce } from '../../../../../src/commerce/proxy';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ kind: string }> };

export async function GET(request: Request, context: Context) {
  const { kind } = await context.params;
  if (kind !== 'live' && kind !== 'ready') return new Response('Not found', { status: 404 });
  return proxyCommerce(request, '/api/v1/health/' + kind);
}
