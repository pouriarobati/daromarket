import type { Metadata } from 'next';
import { cache } from 'react';
import { serverCommerceClient } from '../../src/commerce/server.ts';
import { loadStorefrontConfig } from '../../src/config/server.ts';
import { StorefrontShell } from '../../src/shell/StorefrontShell.tsx';
import { CategoryDirectory } from '../../src/shell/CategoryDirectory.tsx';
import { CategoryDirectoryClient } from '../../src/shell/CategoryDirectoryClient.tsx';

export const dynamic = 'force-dynamic';

const loadCategories = cache(async () => {
  const response = await (
    await serverCommerceClient()
  ).request('storefront.search.products', {
    query: { q: '', page: 1 },
  });
  return response.body.categoryFacet.values;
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
