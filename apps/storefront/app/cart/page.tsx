import type { Metadata } from 'next';
import { StorefrontShell } from '../../src/shell/StorefrontShell';
import { CartPage } from '../../src/cart/CartPage';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'سبد خرید | دارومارکت',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <StorefrontShell currentPath="/cart">
      <CartPage />
    </StorefrontShell>
  );
}
