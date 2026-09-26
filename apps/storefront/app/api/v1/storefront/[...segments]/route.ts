import { proxyCommerce } from '../../../../../src/commerce/proxy';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ segments: string[] }> };

async function forward(request: Request, context: Context) {
  const { segments } = await context.params;
  if (!segments.length) return new Response('Not found', { status: 404 });
  const path = '/api/v1/storefront/' + segments.map(encodeURIComponent).join('/');
  return proxyCommerce(request, path);
}
export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const PUT = forward;
export const DELETE = forward;
