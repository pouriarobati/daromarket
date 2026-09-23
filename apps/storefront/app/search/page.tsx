import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { CommerceError, createCommerceClient } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../../src/config/server';
import type { DiscoveryPriceSort } from '../../src/product-discovery/DiscoverySort';
import { SearchResults } from '../../src/search/SearchResults';
import { StorefrontShell } from '../../src/shell/StorefrontShell';

export const dynamic = 'force-dynamic';

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const load = cache(
  async (query: string, page: number, sort: DiscoveryPriceSort, brandId: string) => {
    const config = loadStorefrontConfig();
    try {
      return await createCommerceClient(config.apiOrigin).request('storefront.search.products', {
        query: { q: query, page, ...(sort ? { sort } : {}), ...(brandId ? { brandId } : {}) },
      });
    } catch (error) {
      if (error instanceof CommerceError && [400, 404].includes(error.status)) notFound();
      throw error;
    }
  },
);
async function input(
  props: Props,
): Promise<{ query: string; page: number; sort: DiscoveryPriceSort; brandId: string }> {
  const params = await props.searchParams;
  if (
    Object.keys(params).some((key) => !['q', 'page', 'sort', 'brandId'].includes(key)) ||
    Object.values(params).some(Array.isArray)
  )
    notFound();

  const query = typeof params.q === 'string' ? params.q : '';
  const pageValue = typeof params.page === 'string' ? params.page : '1';
  const rawSort = typeof params.sort === 'string' ? params.sort : '';
  const rawBrandId = typeof params.brandId === 'string' ? params.brandId : '';
  if (
    [...query].length > 200 ||
    !/^[1-9][0-9]{0,3}$/.test(pageValue) ||
    (rawSort !== '' && rawSort !== 'priceAsc' && rawSort !== 'priceDesc') ||
    (rawBrandId !== '' &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        rawBrandId,
      ))
  )
    notFound();
  return {
    query,
    page: Number(pageValue),
    sort: rawSort,
    brandId: rawBrandId.toLowerCase(),
  };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { page } = await input(props);
  return {
    title: page > 1 ? `جستجوی محصولات — صفحه ${page} — دارومارکت` : 'جستجوی محصولات — دارومارکت',
    robots: { index: false, follow: true },
  };
}

export default async function Page(props: Props) {
  const { query, page, sort, brandId } = await input(props);
  const response = await load(query, page, sort, brandId);
  return (
    <StorefrontShell currentPath="/search" searchQuery={query}>
      <SearchResults
        data={response.body}
        requestId={response.headers.get('x-request-id') ?? ''}
        sort={sort}
        brandId={brandId}
      />
    </StorefrontShell>
  );
}
