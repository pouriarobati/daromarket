import { createApiClient } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../../src/config/server';
import { FoundationPage } from '../../src/FoundationPage';
export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };
export default async function Page() {
  const available = await createApiClient(loadStorefrontConfig().apiOrigin)
    .getLiveness()
    .then(
      () => true,
      () => false,
    );
  return <FoundationPage available={available} />;
}
