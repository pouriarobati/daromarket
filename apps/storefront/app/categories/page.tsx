import type { Metadata } from 'next';
import { cache } from 'react';
import { serverCommerceClient } from '../../src/commerce/server.ts';
import { loadStorefrontConfig } from '../../src/config/server.ts';
import { StorefrontShell } from '../../src/shell/StorefrontShell.tsx';
import { CategoryDirectory } from '../../src/shell/CategoryDirectory.tsx';
import { CategoryDirectoryClient } from '../../src/shell/CategoryDirectoryClient.tsx';
import {
  directoryCategories,
  publicDirectoryCategories,
} from '../../src/shell/category-directory-data.ts';

export const dynamic = 'force-dynamic';

const loadCategories = cache(async () => {
  const client = await serverCommerceClient();
  try {
    const publicCategories = await client.request('storefront.catalog.categories');
    return publicDirectoryCategories(publicCategories.body);
  } catch {
    // Rolling deployment: still allow an older API to serve the previous limited directory.
  }
  const [results, home] = await Promise.allSettled([
    client.request('storefront.search.products', { query: { q: '', page: 1 } }),
    client.call('storefront.home'),
  ]);
  if (results.status === 'rejected' && home.status === 'rejected') throw results.reason;
  return directoryCategories(
    results.status === 'fulfilled' ? results.value.body.categoryFacet : null,
    home.status === 'fulfilled' ? home.value : null,
  );
});

export function generateMetadata(): Metadata {
  const config = loadStorefrontConfig();
  return {
    title: 'دسته‌بندی محصولات | دارومارکت',
    description: 'دسته‌بندی‌های محصولات بهداشتی، مکمل و سلامت دارومارکت',
    robots: { index: config.renderMode !== 'client' && config.indexable, follow: true },
  };
}

export default async function CategoriesPage() {
  const config = loadStorefrontConfig();
  const content =
    config.renderMode === 'client' ? (
      <CategoryDirectoryClient />
    ) : (
      <CategoryDirectory categories={await loadCategories()} />
    );

  return <StorefrontShell currentPath="/categories">{content}</StorefrontShell>;
}
