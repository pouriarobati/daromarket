import type { Metadata } from 'next';
import { StorefrontShell } from '../../src/shell/StorefrontShell';
import { CheckoutForm } from '../../src/cart/CheckoutForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'تکمیل خرید | دارومارکت',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <StorefrontShell currentPath="/checkout">
      <CheckoutForm />
    </StorefrontShell>
  );
}
