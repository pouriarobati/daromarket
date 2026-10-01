import { serverCommerceClient } from '../src/commerce/server';
import { loadStorefrontConfig } from '../src/config/server';
import { Homepage } from '../src/home/Homepage';
import { HomepageClient } from '../src/home/HomepageClient';
import { StorefrontShell } from '../src/shell/StorefrontShell';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const config = loadStorefrontConfig();
  if (config.renderMode === 'client')
    return (
      <StorefrontShell currentPath="/">
        <HomepageClient />
      </StorefrontShell>
    );
  const home = await (await serverCommerceClient()).call('storefront.home');
  return (
    <StorefrontShell currentPath="/">
      <Homepage home={home} />
    </StorefrontShell>
  );
}
