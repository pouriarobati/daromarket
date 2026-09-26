import { createApiClient } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../../src/config/server';
import { FoundationPage } from '../../src/FoundationPage';
import { FoundationClient } from '../../src/FoundationClient';
import { StorefrontShell } from '../../src/shell/StorefrontShell';
export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };
export default async function Page() {
  const config = loadStorefrontConfig();
  if (config.environment !== 'production')
    return (
      <StorefrontShell currentPath="/foundation">
        <FoundationClient />
      </StorefrontShell>
    );
  const available = await createApiClient(config.apiOrigin)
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
