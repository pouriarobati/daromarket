import { notFound } from 'next/navigation';
import { LocalPaymentGateway } from '../../../src/cart/LocalPaymentGateway';
import { loadStorefrontConfig, isLocalPaymentStorefront } from '../../../src/config/server';

export const dynamic = 'force-dynamic';

export default async function LocalPaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ attempt?: string }>;
}) {
  const config = loadStorefrontConfig();
  if (!isLocalPaymentStorefront(config)) notFound();
  const { id } = await params;
  const { attempt } = await searchParams;
  const valid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!valid.test(id) || !attempt || !valid.test(attempt)) notFound();
  return <LocalPaymentGateway checkoutId={id} attemptId={attempt} />;
}
