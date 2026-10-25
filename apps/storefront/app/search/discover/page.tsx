import type { Metadata } from 'next';
import { serverCommerceClient } from '../../../src/commerce/server.ts';
import { publicDirectoryCategories } from '../../../src/shell/category-directory-data.ts';
import type { DirectoryCategory } from '../../../src/shell/category-directory-data.ts';
import { SearchDiscovery } from '../../../src/search/SearchDiscovery.tsx';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'جستجو در دارومارکت',
  robots: { index: false, follow: true },
};

async function categories(): Promise<DirectoryCategory[]> {
  try {
    const client = await serverCommerceClient();
    const response = await client.request('storefront.catalog.categories');
    return publicDirectoryCategories(response.body)
      .filter((item) => !item.parentId)
      .slice(0, 12);
  } catch {
    return [];
  }
}

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const params = await searchParams;
  const initialQuery = typeof params.q === 'string' ? params.q.slice(0, 200) : '';
  return <SearchDiscovery initialQuery={initialQuery} categories={await categories()} />;
}
