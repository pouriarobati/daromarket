import { serverCommerceClient } from '../../src/commerce/server';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { CommerceError } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../../src/config/server';
import type { DiscoveryPriceSort } from '../../src/product-discovery/DiscoverySort';
import { SearchResults } from '../../src/search/SearchResults';
import { SearchResultsClient } from '../../src/search/SearchResultsClient';
import { StorefrontShell } from '../../src/shell/StorefrontShell';

export const dynamic = 'force-dynamic';

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}
interface SearchInput {
  query: string;
  page: number;
  sort: DiscoveryPriceSort;
  brandId: string;
  categoryId: string;
  minPriceToman: string;
  maxPriceToman: string;
  inStockOnly: boolean;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const load = cache(async (value: SearchInput) => {
  try {
    return await (
      await serverCommerceClient()
    ).request('storefront.search.products', {
      query: {
        q: value.query,
        page: value.page,
        ...(value.sort ? { sort: value.sort } : {}),
        ...(value.brandId ? { brandId: value.brandId } : {}),
        ...(value.categoryId ? { categoryId: value.categoryId } : {}),
        ...(value.minPriceToman
          ? { minPriceIrr: (BigInt(value.minPriceToman) * 10n).toString() }
          : {}),
        ...(value.maxPriceToman
          ? { maxPriceIrr: (BigInt(value.maxPriceToman) * 10n).toString() }
          : {}),
        ...(value.inStockOnly ? { availability: 'inStock' as const } : {}),
      },
    });
  } catch (error) {
    if (error instanceof CommerceError && [400, 404].includes(error.status)) notFound();
    throw error;
  }
});

async function input(props: Props): Promise<SearchInput> {
  const params = await props.searchParams;
  const allowed = [
    'q',
    'page',
    'sort',
    'brandId',
    'categoryId',
    'minPriceToman',
    'maxPriceToman',
    'availability',
  ];
  if (
    Object.keys(params).some((key) => !allowed.includes(key)) ||
    Object.values(params).some(Array.isArray)
  )
    notFound();
  const query = typeof params.q === 'string' ? params.q : '';
  const pageValue = typeof params.page === 'string' ? params.page : '1';
  const sort = typeof params.sort === 'string' ? params.sort : '';
  const brandId = typeof params.brandId === 'string' ? params.brandId : '';
  const categoryId = typeof params.categoryId === 'string' ? params.categoryId : '';
  const minPriceToman = typeof params.minPriceToman === 'string' ? params.minPriceToman : '';
  const maxPriceToman = typeof params.maxPriceToman === 'string' ? params.maxPriceToman : '';
  const availability = typeof params.availability === 'string' ? params.availability : '';
  if (
    [...query].length > 200 ||
    !/^[1-9][0-9]{0,3}$/.test(pageValue) ||
    !['', 'priceAsc', 'priceDesc', 'newest', 'bestSelling'].includes(sort) ||
    (brandId && !uuid.test(brandId)) ||
    (categoryId && !uuid.test(categoryId)) ||
    (minPriceToman && !/^[0-9]{1,37}$/.test(minPriceToman)) ||
    (maxPriceToman && !/^[0-9]{1,37}$/.test(maxPriceToman)) ||
    (minPriceToman && maxPriceToman && BigInt(minPriceToman) > BigInt(maxPriceToman)) ||
    !['', 'inStock'].includes(availability)
  )
    notFound();
  return {
    query,
    page: Number(pageValue),
    sort: sort as DiscoveryPriceSort,
    brandId: brandId.toLowerCase(),
    categoryId: categoryId.toLowerCase(),
    minPriceToman,
    maxPriceToman,
    inStockOnly: availability === 'inStock',
  };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const value = await input(props);
  return {
    title:
      value.page > 1
        ? 'جستجوی محصولات — صفحه ' + value.page + ' — دارومارکت'
        : 'جستجوی محصولات — دارومارکت',
    robots: { index: false, follow: true },
  };
}

export default async function Page(props: Props) {
  const value = await input(props);
  if (loadStorefrontConfig().renderMode === 'client')
    return (
      <StorefrontShell currentPath="/search" searchQuery={value.query}>
        <SearchResultsClient value={value} />
      </StorefrontShell>
    );
  const response = await load(value);
  return (
    <StorefrontShell currentPath="/search" searchQuery={value.query}>
      <SearchResults
        data={response.body}
        requestId={response.headers.get('x-request-id') ?? ''}
        sort={value.sort}
        brandId={value.brandId}
        categoryId={value.categoryId}
        minPriceToman={value.minPriceToman}
        maxPriceToman={value.maxPriceToman}
        inStockOnly={value.inStockOnly}
      />
    </StorefrontShell>
  );
}
