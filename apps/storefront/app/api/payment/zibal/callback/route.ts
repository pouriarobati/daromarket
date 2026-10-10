import { NextResponse } from 'next/server';
import { proxyCommerce } from '../../../../../src/commerce/proxy';
import { loadStorefrontConfig } from '../../../../../src/config/server';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(request: Request) {
  const configuration = loadStorefrontConfig();
  if (
    process.env.DARO_ENV !== 'production' ||
    process.env.DARO_ZIBAL_ENABLED !== 'true' ||
    process.env.DARO_ZIBAL_REAL_PAYMENTS_ACKNOWLEDGED !== 'true'
  )
    return new Response('Not Found', { status: 404 });
  const verified = await proxyCommerce(request, '/api/v1/payments/zibal/callback');
  if (!verified.ok) return new Response('وضعیت پرداخت در حال بررسی است.', { status: 202 });
  const outcome = (await verified.json().catch(() => null)) as {
    checkoutId?: string;
    result?: string;
  } | null;
  if (!outcome?.checkoutId || !UUID.test(outcome.checkoutId))
    return new Response('شناسه سفارش نامعتبر است.', { status: 502 });
  const result = outcome.result === 'success' ? 'success' : 'pending';
  const destination = new URL('/checkout/' + outcome.checkoutId, configuration.publicOrigin);
  destination.searchParams.set('payment', result);
  return NextResponse.redirect(destination, { status: 303 });
}
