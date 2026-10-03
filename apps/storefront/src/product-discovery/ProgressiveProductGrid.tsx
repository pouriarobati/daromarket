'use client';

import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import type { components } from '@daromarket/api-client';
import { browserCommerceClient } from '../commerce/browser.ts';
import { ProductCard } from './ProductCard.tsx';
import type { DiscoveryPriceSort } from './DiscoverySort.tsx';

type S = components['schemas'];
type Product = S['ProductCard'];

type CategorySource = {
  kind: 'category';
  resourceId: string;
  sort: DiscoveryPriceSort;
  brandId: string;
};

type BrandSource = {
  kind: 'brand';
  resourceId: string;
  sort: DiscoveryPriceSort;
};

type SearchSource = {
  kind: 'search';
  query: string;
  sort: DiscoveryPriceSort;
  brandId: string;
  categoryId: string;
  minPriceToman: string;
  maxPriceToman: string;
  inStockOnly: boolean;
};

type Source = CategorySource | BrandSource | SearchSource;

interface Props {
  initialItems: Product[];
  initialRequestId: string;
  initialPage: number;
  pageCount: number;
  total: number;
  pageSize: number;
  pageHref: string;
  source: Source;
  analyticsContext?: string;
  secondaryClickEvent?: 'search_result_click';
}

type Entry = {
  product: Product;
  requestId: string;
  position: number;
};

function hrefForPage(baseHref: string, page: number): string {
  const url = new URL(baseHref, 'https://daromarket.local');
  if (page <= 1) url.searchParams.delete('page');
  else url.searchParams.set('page', String(page));
  const query = url.searchParams.toString();
  return url.pathname + (query ? '?' + query : '');
}

function productKey(product: Product, fallback: string): string {
  const value = product as unknown;
  if (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    value.id
  )
    return value.id;
  return fallback;
}

function initialEntries(
  items: Product[],
  requestId: string,
  page: number,
  pageSize: number,
): Entry[] {
  const offset = (page - 1) * pageSize;
  return items.map((product, index) => ({
    product,
    requestId,
    position: offset + index,
  }));
}
async function fetchPage(source: Source, page: number, signal: AbortSignal) {
  const client = browserCommerceClient();

  if (source.kind === 'category') {
    return client.request('storefront.category', {
      params: { id: source.resourceId },
      query: {
        page,
        ...(source.sort ? { sort: source.sort } : {}),
        ...(source.brandId ? { brandId: source.brandId } : {}),
      },
      signal,
    });
  }

  if (source.kind === 'brand') {
    return client.request('storefront.brand', {
      params: { id: source.resourceId },
      query: {
        page,
        ...(source.sort ? { sort: source.sort } : {}),
      },
      signal,
    });
  }

  return client.request('storefront.search.products', {
    query: {
      q: source.query,
      page,
      ...(source.sort ? { sort: source.sort } : {}),
      ...(source.brandId ? { brandId: source.brandId } : {}),
      ...(source.categoryId ? { categoryId: source.categoryId } : {}),
      ...(source.minPriceToman
        ? { minPriceIrr: (BigInt(source.minPriceToman) * 10n).toString() }
        : {}),
      ...(source.maxPriceToman
        ? { maxPriceIrr: (BigInt(source.maxPriceToman) * 10n).toString() }
        : {}),
      ...(source.inStockOnly ? { availability: 'inStock' as const } : {}),
    },
    signal,
  });
}

function modifierClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
}

export function ProgressiveProductGrid({
  initialItems,
  initialRequestId,
  initialPage,
  pageCount,
  total,
  pageSize,
  pageHref,
  source,
  analyticsContext,
  secondaryClickEvent,
}: Props) {
  const [entries, setEntries] = useState<Entry[]>(() =>
    initialEntries(initialItems, initialRequestId, initialPage, pageSize),
  );
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [resolvedPageCount, setResolvedPageCount] = useState(pageCount);
  const [resolvedTotal, setResolvedTotal] = useState(total);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    controllerRef.current?.abort();
    setEntries(initialEntries(initialItems, initialRequestId, initialPage, pageSize));
    setCurrentPage(initialPage);
    setResolvedPageCount(pageCount);
    setResolvedTotal(total);
    setLoading(false);
    setError('');
  }, [initialItems, initialRequestId, initialPage, pageCount, pageSize, pageHref, total]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const renderedCount = entries.length;
  const progress = useMemo(
    () =>
      new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(renderedCount) +
      ' از ' +
      new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(resolvedTotal),
    [renderedCount, resolvedTotal],
  );

  const nextPage = currentPage + 1;
  const hasNext = nextPage <= resolvedPageCount;
  const nextHref = hasNext ? hrefForPage(pageHref, nextPage) : '';
  const previousHref = initialPage > 1 ? hrefForPage(pageHref, Math.max(1, initialPage - 1)) : '';

  async function loadMore(event: MouseEvent<HTMLAnchorElement>) {
    if (modifierClick(event) || !hasNext || loading) return;
    event.preventDefault();
    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;
    setLoading(true);
    setError('');
    try {
      const response = await fetchPage(source, nextPage, controller.signal);
      const offset = (response.body.pageInfo.page - 1) * response.body.pageInfo.pageSize;
      const requestId = response.headers.get('x-request-id') ?? '';
      const incoming = response.body.items.map((product, index) => ({
        product,
        requestId,
        position: offset + index,
      }));
      setEntries((current) => {
        const seen = new Set(
          current.map((entry, index) => productKey(entry.product, 'current-' + index)),
        );
        const unique = incoming.filter(
          (entry, index) => !seen.has(productKey(entry.product, 'incoming-' + index)),
        );
        return [...current, ...unique];
      });
      setCurrentPage(response.body.pageInfo.page);
      setResolvedPageCount(response.body.pageInfo.pageCount);
      setResolvedTotal(response.body.pageInfo.total);
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError(
        reason instanceof Error
          ? 'بارگذاری محصولات بیشتر انجام نشد. می‌توانید مستقیماً به صفحه بعد بروید.'
          : 'بارگذاری محصولات بیشتر انجام نشد.',
      );
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
      setLoading(false);
    }
  }

  return (
    <>
      <ul className="product-grid" role="list">
        {entries.map((entry, index) => (
          <li key={productKey(entry.product, 'product-' + index)}>
            <ProductCard
              product={entry.product}
              requestId={entry.requestId}
              primary={index === 0}
              analyticsPosition={entry.position}
              {...(analyticsContext ? { analyticsContext } : {})}
              {...(secondaryClickEvent ? { secondaryClickEvent } : {})}
            />
          </li>
        ))}
      </ul>

      {(previousHref || hasNext) && (
        <nav className="progressive-pagination" aria-label="بارگذاری محصولات">
          <span className="progressive-pagination__progress">{progress} محصول</span>
          <div className="progressive-pagination__actions">
            {previousHref && (
              <a className="progressive-pagination__secondary" rel="prev" href={previousHref}>
                صفحه قبل
              </a>
            )}
            {hasNext && (
              <a
                className="progressive-pagination__primary"
                rel="next"
                href={nextHref}
                aria-busy={loading || undefined}
                onClick={(event) => {
                  void loadMore(event);
                }}
              >
                {loading ? 'در حال بارگذاری…' : 'نمایش محصولات بیشتر'}
              </a>
            )}
          </div>
          {error && (
            <p className="progressive-pagination__error" role="alert">
              {error}
            </p>
          )}
        </nav>
      )}
    </>
  );
}
