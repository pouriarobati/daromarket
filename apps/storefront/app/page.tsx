import { createCommerceClient } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../src/config/server';
import { Homepage } from '../src/home/Homepage';
import { HomepageClient } from '../src/home/HomepageClient';
import { StorefrontShell } from '../src/shell/StorefrontShell';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const config = loadStorefrontConfig();
  if (config.environment !== 'production')
    return (
      <StorefrontShell currentPath="/">
        <HomepageClient />
      </StorefrontShell>
    );
  const home = await createCommerceClient(config.apiOrigin).call('storefront.home');
  return (
    <StorefrontShell currentPath="/">
      <Homepage home={home} />
    </StorefrontShell>
  );
}
