import { createApiClient } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../../src/config/server';
import { FoundationPage } from '../../src/FoundationPage';
import { StorefrontShell } from '../../src/shell/StorefrontShell';
export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };
export default async function Page() {
  const available = await createApiClient(loadStorefrontConfig().apiOrigin)
    .getLiveness()
    .then(
      () => true,
      () => false,
    );
  return (
    <StorefrontShell currentPath="/foundation">
      <FoundationPage available={available} />
    </StorefrontShell>
  );
}
