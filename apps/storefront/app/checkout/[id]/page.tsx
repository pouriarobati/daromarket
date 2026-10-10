import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StorefrontShell } from '../../../src/shell/StorefrontShell';
import { CheckoutSummary } from '../../../src/cart/CheckoutSummary';
import { loadStorefrontFeatures } from '../../../src/config/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'خلاصه خرید | دارومارکت',
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    notFound();

  return (
    <StorefrontShell currentPath="/checkout">
      <CheckoutSummary
        id={id.toLowerCase()}
        zibalAvailable={loadStorefrontFeatures().zibalEnabled}
      />
    </StorefrontShell>
  );
}
