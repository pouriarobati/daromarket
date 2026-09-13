import { createApiClient } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../src/config/server';
import { FoundationPage } from '../src/FoundationPage';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const config = loadStorefrontConfig();
  const available = await createApiClient(config.apiOrigin)
    .getLiveness()
    .then(
      () => true,
      () => false,
    );
  return <FoundationPage available={available} />;
}
