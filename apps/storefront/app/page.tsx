import { createCommerceClient } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../src/config/server';
import { Homepage } from '../src/home/Homepage';
import { StorefrontShell } from '../src/shell/StorefrontShell';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const config = loadStorefrontConfig();
  const navigation = await createCommerceClient(config.apiOrigin).call('storefront.navigation');
  return (
    <StorefrontShell currentPath="/">
      <Homepage navigation={navigation} />
    </StorefrontShell>
  );
}
