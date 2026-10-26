import type { Metadata } from 'next';
import { cache } from 'react';
import { CommerceError } from '@daromarket/api-client';
import { serverCommerceClient } from '../src/commerce/server';
import { loadStorefrontConfig } from '../src/config/server';
import { Homepage } from '../src/home/Homepage';
import { HomepageClient } from '../src/home/HomepageClient';
import { StorefrontShell } from '../src/shell/StorefrontShell';

export const dynamic = 'force-dynamic';

const loadHome = cache(async () => (await serverCommerceClient()).call('storefront.home'));

export async function generateMetadata(): Promise<Metadata> {
  const config = loadStorefrontConfig();
  if (config.renderMode === 'client')
    return { title: 'دارومارکت', robots: { index: false, follow: false } };

  try {
    await loadHome();
    return {
      title: 'دارومارکت',
      robots: { index: config.indexable, follow: true },
      alternates: { canonical: new URL('/', config.publicOrigin).toString() },
    };
  } catch (error) {
    // Keep an upstream Home failure out of the index even when Next streams the error boundary
    // with an HTTP 200 response.
    if (error instanceof CommerceError && error.status >= 500)
      return {
        title: 'دارومارکت — خطای موقت',
        robots: { index: false, follow: false },
      };
    throw error;
  }
}

export default async function Page() {
  const config = loadStorefrontConfig();
  if (config.renderMode === 'client')
    return (
      <StorefrontShell currentPath="/">
        <HomepageClient />
      </StorefrontShell>
    );

  const home = await loadHome();
  return (
    <StorefrontShell currentPath="/">
      <Homepage home={home} />
    </StorefrontShell>
  );
}
