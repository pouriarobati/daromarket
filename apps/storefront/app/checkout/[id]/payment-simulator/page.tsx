import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { localPaymentVisible } from '../../../../src/cart/local-payment-visible';
import { LocalPaymentGateway } from '../../../../src/cart/LocalPaymentGateway';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'درگاه آزمایشی | دارومارکت',
  robots: { index: false, follow: false },
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ attemptId?: string }>;
}) {
  const [{ id }, query, h] = await Promise.all([params, searchParams, headers()]);
  if (
    !localPaymentVisible(h.get('host')) ||
    !UUID.test(id) ||
    !query.attemptId ||
    !UUID.test(query.attemptId)
  )
    notFound();
  return <LocalPaymentGateway checkoutId={id} attemptId={query.attemptId} />;
}
