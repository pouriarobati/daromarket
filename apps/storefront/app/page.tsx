import { createCommerceClient } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../src/config/server';
import { Homepage } from '../src/home/Homepage';
import { StorefrontShell } from '../src/shell/StorefrontShell';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const config = loadStorefrontConfig();
  const home = await createCommerceClient(config.apiOrigin).call('storefront.home');
  return (
    <StorefrontShell currentPath="/">
      <Homepage home={home} />
    </StorefrontShell>
  );
}
