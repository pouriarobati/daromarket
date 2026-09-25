import { proxyCommerce } from '../../../../src/commerce/proxy';

export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ segments: string[] }> };

async function forward(request: Request, context: Context) {
  const { segments } = await context.params;
  if (!segments.length) return new Response('Not found', { status: 404 });
  const apiPath =
    segments[0] === 'otp' && segments.length === 2
      ? '/api/v1/storefront/auth/otp/' + segments[1]
      : '/api/v1/storefront/account/' + segments.map(encodeURIComponent).join('/');
  return proxyCommerce(request, apiPath);
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const PUT = forward;
export const DELETE = forward;
