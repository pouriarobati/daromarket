'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { components } from '@daromarket/api-client';
import { ProductContent, CategoryContent, BrandContent } from '../CommerceDocument.tsx';
import type { DiscoveryPriceSort } from '../product-discovery/DiscoverySort.tsx';
import { browserCommerceClient } from './browser.ts';

type S = components['schemas'];
type Loaded =
  | { kind: 'product'; data: S['ProductPage']; requestId: string }
  | {
      kind: 'category';
      data: S['CategoryPage'];
      requestId: string;
      sort: DiscoveryPriceSort;
      brandId: string;
      minPriceToman: string;
      maxPriceToman: string;
      inStockOnly: boolean;
    }
  | {
      kind: 'brand';
      data: S['BrandPage'];
      requestId: string;
      sort: DiscoveryPriceSort;
      minPriceToman: string;
      maxPriceToman: string;
      inStockOnly: boolean;
    };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function StorefrontDocumentClient({ path }: { path: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryKey = searchParams.toString();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const query = useMemo(() => {
    const keys = [...new Set([...searchParams.keys()])];
    if (
      keys.some(
        (key) =>
          ![
            'page',
            'selectedSkuId',
            'sort',
            'brandId',
            'minPriceToman',
            'maxPriceToman',
            'availability',
          ].includes(key),
      )
    )
      return null;
    if (keys.some((key) => searchParams.getAll(key).length !== 1)) return null;
    const page = searchParams.get('page') ?? '1';
    const selected = searchParams.get('selectedSkuId') ?? '';
    const rawSort = searchParams.get('sort') ?? '';
    const rawBrand = searchParams.get('brandId') ?? '';
    const minPriceToman = searchParams.get('minPriceToman') ?? '';
    const maxPriceToman = searchParams.get('maxPriceToman') ?? '';
    const availability = searchParams.get('availability') ?? '';
    if (
      rawSort &&
      rawSort !== 'priceAsc' &&
      rawSort !== 'priceDesc' &&
      rawSort !== 'newest' &&
      rawSort !== 'bestSelling'
    )
      return null;
    if (
      (rawBrand && !uuid.test(rawBrand)) ||
      (minPriceToman && !/^[0-9]{1,37}$/.test(minPriceToman)) ||
      (maxPriceToman && !/^[0-9]{1,37}$/.test(maxPriceToman)) ||
      (minPriceToman && maxPriceToman && BigInt(minPriceToman) > BigInt(maxPriceToman)) ||
      !['', 'inStock'].includes(availability)
    )
      return null;
    return {
      page,
      selected,
      sort: rawSort as DiscoveryPriceSort,
      brandId: rawBrand.toLowerCase(),
      minPriceToman,
      maxPriceToman,
      inStockOnly: availability === 'inStock',
      hasPage: searchParams.has('page'),
      hasSelected: searchParams.has('selectedSkuId'),
      hasSort: searchParams.has('sort'),
      hasBrand: searchParams.has('brandId'),
      hasMinPrice: searchParams.has('minPriceToman'),
      hasMaxPrice: searchParams.has('maxPriceToman'),
      hasAvailability: searchParams.has('availability'),
    };
  }, [queryKey, searchParams]);

  useEffect(() => {
    if (!query) {
      setError('پارامترهای URL معتبر نیستند.');
      return;
    }
    const controller = new AbortController();
    const client = browserCommerceClient();
    setLoaded(null);
    setError('');
    void (async () => {
      try {
        const route = await client.call('storefront.route', {
          query: { path },
          signal: controller.signal,
        });
        if (route.kind === 'redirect' && route.redirectPath) {
          router.replace(route.redirectPath);
          return;
        }
        if (!route.resourceId) throw new Error('Resource not found');

        if (route.kind === 'product') {
          if (
            query.hasPage ||
            query.hasSort ||
            query.hasBrand ||
            query.hasMinPrice ||
            query.hasMaxPrice ||
            query.hasAvailability
          )
            throw new Error('Invalid product query');
          const response = await client.request('storefront.product', {
            params: { id: route.resourceId },
            ...(query.hasSelected ? { query: { selectedSkuId: query.selected } } : {}),
            signal: controller.signal,
          });
          if (response.body.seo.path !== path) {
            router.replace(response.body.seo.path);
            return;
          }
          setLoaded({
            kind: 'product',
            data: response.body,
            requestId: response.headers.get('x-request-id') ?? '',
          });
          return;
        }

        if (
          query.hasSelected ||
          !/^[1-9][0-9]{0,3}$/.test(query.page) ||
          (route.kind === 'brand' && query.hasBrand)
        )
          throw new Error('Invalid listing query');
        if (route.kind === 'category') {
          const response = await client.request('storefront.category', {
            params: { id: route.resourceId },
            query: {
              page: Number(query.page),
              ...(query.sort ? { sort: query.sort } : {}),
              ...(query.brandId ? { brandId: query.brandId } : {}),
              ...(query.minPriceToman
                ? { minPriceIrr: (BigInt(query.minPriceToman) * 10n).toString() }
                : {}),
              ...(query.maxPriceToman
                ? { maxPriceIrr: (BigInt(query.maxPriceToman) * 10n).toString() }
                : {}),
              ...(query.inStockOnly ? { availability: 'inStock' as const } : {}),
            },
            signal: controller.signal,
          });
          if (response.body.seo.path !== path) {
            router.replace(response.body.seo.path);
            return;
          }
          setLoaded({
            kind: 'category',
            data: response.body,
            requestId: response.headers.get('x-request-id') ?? '',
            sort: query.sort,
            brandId: query.brandId,
            minPriceToman: query.minPriceToman,
            maxPriceToman: query.maxPriceToman,
            inStockOnly: query.inStockOnly,
          });
          return;
        }

        const response = await client.request('storefront.brand', {
          params: { id: route.resourceId },
          query: {
            page: Number(query.page),
            ...(query.sort ? { sort: query.sort } : {}),
            ...(query.minPriceToman
              ? { minPriceIrr: (BigInt(query.minPriceToman) * 10n).toString() }
              : {}),
            ...(query.maxPriceToman
              ? { maxPriceIrr: (BigInt(query.maxPriceToman) * 10n).toString() }
              : {}),
            ...(query.inStockOnly ? { availability: 'inStock' as const } : {}),
          },
          signal: controller.signal,
        });
        if (response.body.seo.path !== path) {
          router.replace(response.body.seo.path);
          return;
        }
        setLoaded({
          kind: 'brand',
          data: response.body,
          requestId: response.headers.get('x-request-id') ?? '',
          sort: query.sort,
          minPriceToman: query.minPriceToman,
          maxPriceToman: query.maxPriceToman,
          inStockOnly: query.inStockOnly,
        });
      } catch {
        if (controller.signal.aborted) return;
        setError('اطلاعات این صفحه موقتاً در دسترس نیست. لطفاً دوباره تلاش کنید.');
      }
    })();
    return () => controller.abort();
  }, [path, query, router, retry]);

  if (error)
    return (
      <section className="plp__empty" role="alert">
        <h2>دریافت اطلاعات انجام نشد</h2>
        <p>{error}</p>
        <button className="ui-button" onClick={() => setRetry((value) => value + 1)}>
          تلاش دوباره
        </button>
      </section>
    );
  if (!loaded) return <p role="status">در حال دریافت اطلاعات…</p>;
  if (loaded.kind === 'product') return <ProductContent data={loaded.data} />;
  if (loaded.kind === 'category')
    return (
      <CategoryContent
        data={loaded.data}
        requestId={loaded.requestId}
        sort={loaded.sort}
        brandId={loaded.brandId}
        minPriceToman={loaded.minPriceToman}
        maxPriceToman={loaded.maxPriceToman}
        inStockOnly={loaded.inStockOnly}
      />
    );
  return (
    <BrandContent
      data={loaded.data}
      requestId={loaded.requestId}
      sort={loaded.sort}
      minPriceToman={loaded.minPriceToman}
      maxPriceToman={loaded.maxPriceToman}
      inStockOnly={loaded.inStockOnly}
    />
  );
}
