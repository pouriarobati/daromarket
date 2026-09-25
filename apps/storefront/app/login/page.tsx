import type { Metadata } from 'next';
import { StorefrontShell } from '../../src/shell/StorefrontShell';
import { LoginForm } from '../../src/account/AccountClient';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'ورود | دارومارکت',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <StorefrontShell currentPath="/login">
      <LoginForm />
    </StorefrontShell>
  );
}
