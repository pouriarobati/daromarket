'use client';

import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import type { components } from '@daromarket/api-client';
import { browserCommerceClient } from '../commerce/browser.ts';
import { ArticleCard } from './ArticleCard.tsx';

type ArticlePage = components['schemas']['PublicArticlePage'];
type Article = ArticlePage['items'][number];

type HistoryMarker = {
  key: string;
  basePage: number;
  page: number;
  scrollY: number;
};

const historyField = '__daromarketProgressiveArticles';

function hrefForPage(basePath: string, page: number): string {
  return page <= 1 ? basePath : basePath + '?page=' + page;
}

function historyState(): Record<string, unknown> {
  const state: unknown = window.history.state;
  return state && typeof state === 'object' ? (state as Record<string, unknown>) : {};
}

function readMarker(state: unknown): HistoryMarker | null {
  if (!state || typeof state !== 'object') return null;
  const value = (state as Record<string, unknown>)[historyField];
  if (!value || typeof value !== 'object') return null;
  const marker = value as Record<string, unknown>;
  if (
    typeof marker['key'] !== 'string' ||
    !Number.isInteger(marker['basePage']) ||
    !Number.isInteger(marker['page']) ||
    typeof marker['scrollY'] !== 'number'
  )
    return null;
  return marker as HistoryMarker;
}

function flattenPages(
  pages: Map<number, Article[]>,
  fromPage: number,
  toPage: number,
): Article[] | null {
  const articles: Article[] = [];
  const seen = new Set<string>();
  for (let page = fromPage; page <= toPage; page += 1) {
    const batch = pages.get(page);
    if (!batch) return null;
    for (const article of batch) {
      if (seen.has(article.id)) continue;
      seen.add(article.id);
      articles.push(article);
    }
  }
  return articles;
}

function updateCanonical(href: string): void {
  const absolute = new URL(href, window.location.origin).href;
  for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]'))
    link.href = absolute;
}

function modifiedClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
}

export function ProgressiveArticleGrid({
  page,
  basePath,
  category,
  tag,
}: {
  page: ArticlePage;
  basePath: string;
  category?: string;
  tag?: string;
}) {
  const basePage = page.pageInfo.page;
  const [articles, setArticles] = useState<Article[]>(page.items);
  const [currentPage, setCurrentPage] = useState(basePage);
  const [pageCount, setPageCount] = useState(page.pageInfo.pageCount);
  const [total, setTotal] = useState(page.pageInfo.total);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [enhanced, setEnhanced] = useState(false);
  const [autoPaging, setAutoPaging] = useState(false);
  const cachedPages = useRef(new Map<number, Article[]>([[basePage, page.items]]));
  const requestRef = useRef<AbortController | null>(null);
  const loadingRef = useRef(false);
  const scrollBeforeAppend = useRef<number | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<HTMLAnchorElement>(null);

  function saveScroll(): void {
    const marker = readMarker(window.history.state);
    if (!marker || marker.key !== basePath || marker.basePage !== basePage) return;
    window.history.replaceState(
      {
        ...historyState(),
        [historyField]: { ...marker, scrollY: window.scrollY } satisfies HistoryMarker,
      },
      '',
      window.location.href,
    );
  }

  useEffect(() => {
    window.history.replaceState(
      {
        ...historyState(),
        [historyField]: {
          key: basePath,
          basePage,
          page: basePage,
          scrollY: window.scrollY,
        } satisfies HistoryMarker,
      },
      '',
      window.location.href,
    );

    const restore = (event: PopStateEvent) => {
      const marker = readMarker(event.state);
      if (!marker || marker.key !== basePath || marker.basePage !== basePage) {
        window.location.reload();
        return;
      }
      const restored = flattenPages(cachedPages.current, basePage, marker.page);
      if (!restored) {
        window.location.reload();
        return;
      }
      requestRef.current?.abort();
      loadingRef.current = false;
      setLoading(false);
      setError('');
      setArticles(restored);
      setCurrentPage(marker.page);
      updateCanonical(hrefForPage(basePath, marker.page));
      requestAnimationFrame(() => window.scrollTo({ top: marker.scrollY, behavior: 'auto' }));
    };

    window.addEventListener('pagehide', saveScroll);
    window.addEventListener('popstate', restore);
    return () => {
      requestRef.current?.abort();
      window.removeEventListener('pagehide', saveScroll);
      window.removeEventListener('popstate', restore);
    };
  }, [basePath, basePage]);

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

  useLayoutEffect(() => {
    if (scrollBeforeAppend.current === null) return;
    const top = scrollBeforeAppend.current;
    scrollBeforeAppend.current = null;
    window.scrollTo({ top, behavior: 'instant' });
  }, [articles]);

  const hasNext = currentPage < pageCount;
  const nextPage = currentPage + 1;
  const nextHref = hasNext ? hrefForPage(basePath, nextPage) : '';
  const previousHref =
    currentPage > basePage
      ? hrefForPage(basePath, currentPage - 1)
      : basePage > 1
        ? hrefForPage(basePath, basePage - 1)
        : '';

  useEffect(() => {
    if (!autoPaging || loading || error || !hasNext) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current?.click();
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [autoPaging, currentPage, error, hasNext, loading]);

  async function loadMore(event: MouseEvent<HTMLAnchorElement>) {
    if (modifiedClick(event) || !hasNext) return;
    event.preventDefault();
    if (loadingRef.current) return;
    loadingRef.current = true;
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setError('');

    try {
      const response = await browserCommerceClient().request('storefront.content.article.list', {
        query: {
          page: nextPage,
          pageSize: page.pageInfo.pageSize,
          ...(category ? { category } : {}),
          ...(tag ? { tag } : {}),
        },
        signal: controller.signal,
      });
      const result = response.body;
      if (result.pageInfo.page !== nextPage) throw new Error('Unexpected article page');

      cachedPages.current.set(nextPage, result.items);
      const combined = flattenPages(cachedPages.current, basePage, nextPage);
      if (!combined) throw new Error('Article page cache is incomplete');

      saveScroll();
      const href = hrefForPage(basePath, nextPage);
      window.history.pushState(
        {
          ...historyState(),
          [historyField]: {
            key: basePath,
            basePage,
            page: nextPage,
            scrollY: window.scrollY,
          } satisfies HistoryMarker,
        },
        '',
        href,
      );
      updateCanonical(href);

      // Prevent the browser from anchoring the footer and loading every page at once.
      scrollBeforeAppend.current = window.scrollY;
      setArticles(combined);
      setCurrentPage(nextPage);
      setPageCount(result.pageInfo.pageCount);
      setTotal(result.pageInfo.total);
      setAnnouncement(
        'صفحه ' +
          new Intl.NumberFormat('fa-IR').format(nextPage) +
          ' بارگذاری شد؛ ' +
          new Intl.NumberFormat('fa-IR').format(combined.length) +
          ' مقاله نمایش داده می‌شود.',
      );
    } catch {
      if (!controller.signal.aborted)
        setError('بارگذاری مقالات بیشتر انجام نشد. لطفاً دوباره تلاش کنید.');
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      loadingRef.current = false;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <>
      <div
        className="readings-grid"
        onClickCapture={(event) => {
          if ((event.target as Element).closest('a[href]')) saveScroll();
        }}
      >
        {articles.map((article) => (
          <ArticleCard key={article.id} article={article} />
        ))}
      </div>

      {hasNext && (
        <div ref={sentinelRef} className="progressive-pagination__sentinel" aria-hidden="true" />
      )}

      {(previousHref || hasNext) && (
        <nav
          className={
            'progressive-pagination' +
            (enhanced ? ' progressive-pagination--enhanced' : '') +
            (autoPaging && !error ? ' progressive-pagination--auto' : '') +
            (error ? ' progressive-pagination--error' : '')
          }
          aria-label="بارگذاری مقالات"
        >
          <span className="progressive-pagination__progress">
            {new Intl.NumberFormat('fa-IR').format(articles.length)} از{' '}
            {new Intl.NumberFormat('fa-IR').format(total)} مقاله
          </span>
          <div className="progressive-pagination__actions">
            {previousHref && (
              <a className="progressive-pagination__secondary" rel="prev" href={previousHref}>
                صفحه قبل
              </a>
            )}
            {hasNext && (
              <a
                ref={loadMoreRef}
                className="progressive-pagination__primary"
                rel="next"
                href={nextHref}
                aria-busy={loading || undefined}
                onClick={(event) => void loadMore(event)}
              >
                {loading ? 'در حال بارگذاری…' : 'نمایش مقالات بیشتر'}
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
