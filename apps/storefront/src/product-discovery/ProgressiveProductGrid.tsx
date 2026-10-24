'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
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
  minPriceToman: string;
  maxPriceToman: string;
  inStockOnly: boolean;
};

type BrandSource = {
  kind: 'brand';
  resourceId: string;
  sort: DiscoveryPriceSort;
  minPriceToman: string;
  maxPriceToman: string;
  inStockOnly: boolean;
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

type Source =
  CategorySource | BrandSource | SearchSource | { kind: 'collection'; resourceId: string };

interface Props {
  initialItems: Product[];
  initialRequestId: string;
  initialPage: number;
  pageCount: number;
  total: number | null;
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

type ProgressiveHistory = {
  key: string;
  basePage: number;
  page: number;
  scrollY: number;
};

const progressiveHistoryKey = '__daromarketProgressive';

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

function currentHistoryState(): Record<string, unknown> {
  const state: unknown = window.history.state;
  return state && typeof state === 'object' ? (state as Record<string, unknown>) : {};
}

function readProgressiveHistory(state: unknown): ProgressiveHistory | null {
  if (!state || typeof state !== 'object') return null;
  const value = (state as Record<string, unknown>)[progressiveHistoryKey];
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Record<string, unknown>;
  return typeof candidate['key'] === 'string' &&
    Number.isInteger(candidate['basePage']) &&
    Number.isInteger(candidate['page']) &&
    typeof candidate['scrollY'] === 'number'
    ? {
        key: candidate['key'],
        basePage: candidate['basePage'] as number,
        page: candidate['page'] as number,
        scrollY: candidate['scrollY'],
      }
    : null;
}

function updateCanonical(href: string): void {
  const absolute = new URL(href, window.location.origin).href;
  for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]'))
    link.href = absolute;
}

function flattenPages(
  pages: Map<number, Entry[]>,
  basePage: number,
  targetPage: number,
): Entry[] | null {
  const result: Entry[] = [];
  const seen = new Set<string>();
  for (let page = basePage; page <= targetPage; page += 1) {
    const entries = pages.get(page);
    if (!entries) return null;
    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index]!;
      const key = productKey(entry.product, `page-${page}-product-${index}`);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(entry);
    }
  }
  return result;
}

async function fetchPage(source: Source, page: number, signal: AbortSignal) {
  const client = browserCommerceClient();

  if (source.kind === 'collection') {
    const response = await client.request('storefront.collection', {
      params: { id: source.resourceId },
      query: { page },
      signal,
    });
    return {
      ...response,
      body: {
        ...response.body,
        pageInfo: {
          page,
          pageSize: 24,
          pageCount: page + (response.body.pageInfo?.hasNextPage ? 1 : 0),
          total: null,
        },
      },
    };
  }

  if (source.kind === 'category') {
    return client.request('storefront.category', {
      params: { id: source.resourceId },
      query: {
        page,
        ...(source.sort ? { sort: source.sort } : {}),
        ...(source.brandId ? { brandId: source.brandId } : {}),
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

  if (source.kind === 'brand') {
    return client.request('storefront.brand', {
      params: { id: source.resourceId },
      query: {
        page,
        ...(source.sort ? { sort: source.sort } : {}),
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
  const [announcement, setAnnouncement] = useState('');
  // SSR/no-JS must retain ordinary pagination links. Enhance only in the browser.
  const [enhanced, setEnhanced] = useState(false);
  const [autoPaging, setAutoPaging] = useState(false);
  const appendScrollRef = useRef<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const pageEntriesRef = useRef<Map<number, Entry[]>>(new Map());
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadMoreLinkRef = useRef<HTMLAnchorElement>(null);
  const historyKey = useMemo(() => hrefForPage(pageHref, 1), [pageHref]);

  useEffect(() => {
    controllerRef.current?.abort();
    const initial = initialEntries(initialItems, initialRequestId, initialPage, pageSize);
    pageEntriesRef.current = new Map([[initialPage, initial]]);
    setEntries(initial);
    setCurrentPage(initialPage);
    setResolvedPageCount(pageCount);
    setResolvedTotal(total);
    setLoading(false);
    setError('');
    setAnnouncement('');
  }, [initialItems, initialRequestId, initialPage, pageCount, pageSize, pageHref, total]);

  useEffect(() => {
    const writeCurrentState = (page: number, scrollY: number, mode: 'replace' | 'push') => {
      const state = {
        ...currentHistoryState(),
        [progressiveHistoryKey]: {
          key: historyKey,
          basePage: initialPage,
          page,
          scrollY,
        } satisfies ProgressiveHistory,
      };
      const href = hrefForPage(pageHref, page);
      if (mode === 'push') window.history.pushState(state, '', href);
      else window.history.replaceState(state, '', window.location.href);
    };

    writeCurrentState(currentPage, window.scrollY, 'replace');

    const saveScroll = () => {
      const marker = readProgressiveHistory(window.history.state);
      if (!marker || marker.key !== historyKey) return;
      writeCurrentState(marker.page, window.scrollY, 'replace');
    };
    const restore = (event: PopStateEvent) => {
      const marker = readProgressiveHistory(event.state);
      if (!marker || marker.key !== historyKey || marker.basePage !== initialPage) {
        window.location.reload();
        return;
      }
      const restored = flattenPages(pageEntriesRef.current, marker.basePage, marker.page);
      if (!restored) {
        window.location.reload();
        return;
      }
      controllerRef.current?.abort();
      setEntries(restored);
      setCurrentPage(marker.page);
      setLoading(false);
      setError('');
      setAnnouncement('');
      updateCanonical(hrefForPage(pageHref, marker.page));
      requestAnimationFrame(() => window.scrollTo({ top: marker.scrollY, behavior: 'auto' }));
    };

    window.addEventListener('pagehide', saveScroll);
    window.addEventListener('popstate', restore);
    return () => {
      window.removeEventListener('pagehide', saveScroll);
      window.removeEventListener('popstate', restore);
    };
  }, [currentPage, historyKey, initialPage, pageHref]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 39.99rem)');
    const sync = () => {
      setEnhanced(true);
      setAutoPaging(mobile.matches && 'IntersectionObserver' in window);
    };
    sync();
    mobile.addEventListener('change', sync);
    return () => mobile.removeEventListener('change', sync);
  }, []);

  const renderedCount = entries.length;
  const progress = useMemo(
    () =>
      new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(renderedCount) +
      (resolvedTotal === null
        ? ''
        : ' از ' +
          new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(resolvedTotal)),
    [renderedCount, resolvedTotal, source.kind],
  );

  useLayoutEffect(() => {
    const top = appendScrollRef.current;
    if (top === null) return;
    appendScrollRef.current = null;
    window.scrollTo({ top, behavior: 'instant' });
  }, [entries]);

  const nextPage = currentPage + 1;
  const hasNext = nextPage <= resolvedPageCount;
  const nextHref = hasNext ? hrefForPage(pageHref, nextPage) : '';
  const previousHref =
    currentPage > initialPage
      ? hrefForPage(pageHref, currentPage - 1)
      : initialPage > 1
        ? hrefForPage(pageHref, initialPage - 1)
        : '';

  useEffect(() => {
    if (loading || error || !hasNext || !window.matchMedia('(max-width: 39.99rem)').matches) return;
    if (!('IntersectionObserver' in window)) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (observations) => {
        if (observations.some((observation) => observation.isIntersecting))
          loadMoreLinkRef.current?.click();
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [currentPage, error, hasNext, loading]);

  function saveCurrentScroll(): void {
    const marker = readProgressiveHistory(window.history.state);
    if (!marker || marker.key !== historyKey) return;
    window.history.replaceState(
      {
        ...currentHistoryState(),
        [progressiveHistoryKey]: {
          ...marker,
          scrollY: window.scrollY,
        } satisfies ProgressiveHistory,
      },
      '',
      window.location.href,
    );
  }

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
      const loadedPage = response.body.pageInfo.page;
      pageEntriesRef.current.set(loadedPage, incoming);
      const flattened = flattenPages(pageEntriesRef.current, initialPage, loadedPage);
      if (!flattened) throw new Error('Progressive page cache is incomplete');

      saveCurrentScroll();
      const href = hrefForPage(pageHref, loadedPage);
      window.history.pushState(
        {
          ...currentHistoryState(),
          [progressiveHistoryKey]: {
            key: historyKey,
            basePage: initialPage,
            page: loadedPage,
            scrollY: window.scrollY,
          } satisfies ProgressiveHistory,
        },
        '',
        href,
      );
      updateCanonical(href);

      // Do not let a footer scroll anchor follow appended rows and drain every page.
      appendScrollRef.current = window.scrollY;
      setEntries(flattened);
      setCurrentPage(loadedPage);
      setResolvedPageCount(response.body.pageInfo.pageCount);
      setResolvedTotal(response.body.pageInfo.total);
      setAnnouncement(
        `صفحه ${new Intl.NumberFormat('fa-IR').format(loadedPage)} بارگذاری شد؛ ${new Intl.NumberFormat('fa-IR').format(flattened.length)} محصول نمایش داده می‌شود.`,
      );
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError(
        reason instanceof Error
          ? 'بارگذاری محصولات بیشتر انجام نشد. برای ادامه، «نمایش محصولات بیشتر» را انتخاب کنید.'
          : 'بارگذاری محصولات بیشتر انجام نشد.',
      );
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
      setLoading(false);
    }
  }

  return (
    <>
      <ul
        className="product-grid"
        role="list"
        onClickCapture={(event) => {
          if ((event.target as Element).closest('a[href]')) saveCurrentScroll();
        }}
      >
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

      {hasNext && (
        <div ref={sentinelRef} className="progressive-pagination__sentinel" aria-hidden="true" />
      )}

      {(previousHref || hasNext) && (
        <nav
          className={
            'progressive-pagination' +
            (error ? ' progressive-pagination--error' : '') +
            (enhanced ? ' progressive-pagination--enhanced' : '') +
            (autoPaging && !error ? ' progressive-pagination--auto' : '')
          }
          aria-label="بارگذاری محصولات"
        >
          <span className="progressive-pagination__progress">{progress} محصول</span>
          <div className="progressive-pagination__actions">
            {previousHref && (
              <a className="progressive-pagination__secondary" rel="prev" href={previousHref}>
                صفحه قبل
              </a>
            )}
            {hasNext && (
              <a
                ref={loadMoreLinkRef}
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
          <p className="ui-visually-hidden" role="status" aria-live="polite">
            {announcement}
          </p>
        </nav>
      )}
    </>
  );
}
