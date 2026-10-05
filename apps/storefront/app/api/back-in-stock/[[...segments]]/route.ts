import { proxyCommerce } from '../../../../src/commerce/proxy';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ segments?: string[] }> };

async function forward(request: Request, context: Context) {
  const { segments = [] } = await context.params;
  const path =
    '/api/v1/storefront/back-in-stock' +
    (segments.length ? '/' + segments.map(encodeURIComponent).join('/') : '');
  return proxyCommerce(request, path);
}

export const GET = forward;
export const POST = forward;
export const DELETE = forward;
