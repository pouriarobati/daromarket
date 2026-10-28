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
  const [retry, setRetry] = useState(0);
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
  }, [value, retry]);

  if (error)
    return (
      <section className="search-page__state" role="alert">
        <h2>دریافت نتایج جستجو انجام نشد</h2>
        <p>ارتباط با جستجو برقرار نشد. دوباره تلاش کنید یا عبارت جستجو را تغییر دهید.</p>
        <button type="button" onClick={() => setRetry((count) => count + 1)}>
          تلاش مجدد
        </button>
        <a href={'/search/discover?q=' + encodeURIComponent(value.query)}>ویرایش جستجو</a>
      </section>
    );
  if (!data)
    return (
      <section
        className="search-results-loading"
        aria-busy="true"
        role="status"
        aria-label="در حال دریافت نتایج جستجو"
      >
        <div className="search-results-loading__heading" />
        <div className="search-results-loading__cards" aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => (
            <div className="search-results-loading__card" key={index}>
              <div className="search-results-loading__image" />
              <div className="search-results-loading__text" />
              <div className="search-results-loading__text search-results-loading__text--short" />
            </div>
          ))}
        </div>
        <span className="ui-visually-hidden">در حال دریافت نتایج جستجو…</span>
      </section>
    );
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
