'use client';

import { useEffect, useState } from 'react';
import { browserCommerceClient } from '../commerce/browser.ts';
import type { DiscoveryPriceSort } from '../product-discovery/DiscoverySort.tsx';
import { SearchResults } from './SearchResults.tsx';
import type { components } from '@daromarket/api-client';

type SearchPage = components['schemas']['SearchPage'];

export interface SearchInput {
  query: string;
  page: number;
  sort: DiscoveryPriceSort;
  brandId: string;
  categoryId: string;
  minPriceToman: string;
  maxPriceToman: string;
  inStockOnly: boolean;
}

export function SearchResultsClient({ value }: { value: SearchInput }) {
  const [data, setData] = useState<SearchPage | null>(null);
  const [requestId, setRequestId] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError('');
    browserCommerceClient()
      .request('storefront.search.products', {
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
        signal: controller.signal,
      })
      .then((response) => {
        setData(response.body);
        setRequestId(response.headers.get('x-request-id') ?? '');
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : 'Search request failed');
      });
    return () => controller.abort();
  }, [value]);

  if (error)
    return (
      <section className="search-page__state" role="alert">
        <h2>دریافت نتایج جستجو انجام نشد</h2>
        <p>{error}</p>
      </section>
    );
  if (!data) return <p role="status">در حال دریافت نتایج جستجو…</p>;
  return (
    <SearchResults
      data={data}
      requestId={requestId}
      sort={value.sort}
      brandId={value.brandId}
      categoryId={value.categoryId}
      minPriceToman={value.minPriceToman}
      maxPriceToman={value.maxPriceToman}
      inStockOnly={value.inStockOnly}
    />
  );
}
