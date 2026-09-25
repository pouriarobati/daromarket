import type { Metadata } from 'next';
import { StorefrontShell } from '../../src/shell/StorefrontShell';
import { AccountPage } from '../../src/account/AccountClient';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'حساب کاربری | دارومارکت',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <StorefrontShell currentPath="/account">
      <AccountPage />
    </StorefrontShell>
  );
}
