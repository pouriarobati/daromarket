'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Clock3,
  Search,
  Trash2,
  TrendingUp,
  X,
  LayoutGrid,
  Baby,
  Dumbbell,
  Stethoscope,
  Sparkles,
  HeartPulse,
  Pill,
  Scissors,
} from 'lucide-react';
import { browserCommerceClient } from '../commerce/browser.ts';
import { ResponsiveMedia } from '../ui/ResponsiveMedia.tsx';
import { responsiveImageManifest } from '../ui/responsive-media.ts';
import type { DirectoryCategory } from '../shell/category-directory-data.ts';
import { readRecentSearches, saveSearchHistory, writeRecentSearches } from './search-history.ts';

type SuggestionState = {
  query: string;
  status: 'loading' | 'ready' | 'error';
  keywords: string[];
};

function categoryFallback(name: string) {
  if (/مادر|کودک|نوزاد/.test(name)) return <Baby aria-hidden="true" />;
  if (/بدنسازی|ورزشی/.test(name)) return <Dumbbell aria-hidden="true" />;
  if (/مو/.test(name)) return <Scissors aria-hidden="true" />;
  if (/آرایش|زیبایی|پوست/.test(name)) return <Sparkles aria-hidden="true" />;
  if (/بهداشت/.test(name)) return <HeartPulse aria-hidden="true" />;
  if (/پزشک|تجهیزات/.test(name)) return <Stethoscope aria-hidden="true" />;
  if (/مکمل|ویتامین/.test(name)) return <Pill aria-hidden="true" />;
  return <LayoutGrid aria-hidden="true" />;
}

function CategoryDiscoveryMedia({
  category,
  primary,
}: {
  category: DirectoryCategory;
  primary: boolean;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const mediaWrapper = useRef<HTMLSpanElement>(null);
  const hasMedia = Boolean(category.media && responsiveImageManifest(category.media));

  // An image can fail before hydration attaches its onError listener.
  useEffect(() => {
    const image = mediaWrapper.current?.querySelector('img');
    if (image?.complete && image.naturalWidth === 0) setImageFailed(true);
  }, [category.media?.assetId]);

  return (
    <span
      className="search-discovery__category-image"
      ref={mediaWrapper}
      data-media-state={hasMedia && !imageFailed ? 'image' : 'fallback'}
    >
      {hasMedia && category.media && !imageFailed ? (
        <ResponsiveMedia
          media={category.media}
          primary={primary}
          sizes="(max-width: 640px) 100px, 150px"
          alt=""
          pictureClassName="search-discovery__picture"
          imageClassName="search-discovery__img"
          onError={() => setImageFailed(true)}
        />
      ) : (
        categoryFallback(category.name)
      )}
    </span>
  );
}

function resultsPath(term: string): string {
  return '/search?q=' + encodeURIComponent(term);
}

export function SearchDiscovery({
  initialQuery = '',
  categories,
}: {
  initialQuery?: string;
  categories: DirectoryCategory[];
}) {
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(initialQuery);
  const [hydrated, setHydrated] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [popular, setPopular] = useState<string[]>([]);
  const [popularStatus, setPopularStatus] = useState<'loading' | 'ready'>('loading');
  const [suggestion, setSuggestion] = useState<SuggestionState | null>(null);
  const trimmed = query.trim();
  const hasQuery = trimmed.length > 0;
  const eligible = [...trimmed].length >= 2;
  const current = suggestion?.query === trimmed ? suggestion : null;
  const keywords = current?.status === 'ready' ? current.keywords : [];
  const suggestionsLoading = eligible && (!current || current.status === 'loading');

  useEffect(() => {
    setHydrated(true);
    setHistory(readRecentSearches());
    let mounted = true;
    browserCommerceClient()
      .request('storefront.search.topKeywords', {})
      .then((response) => {
        if (mounted) setPopular(response.body.keywords);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setPopularStatus('ready');
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!eligible) {
      setSuggestion(null);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSuggestion({ query: trimmed, status: 'loading', keywords: [] });
      browserCommerceClient()
        .request('storefront.search.suggestions', {
          query: { q: trimmed, limitPerKind: 5 },
          signal: controller.signal,
        })
        .then((response) => {
          if (controller.signal.aborted) return;
          setSuggestion({ query: trimmed, status: 'ready', keywords: response.body.keywords });
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setSuggestion({ query: trimmed, status: 'error', keywords: [] });
        });
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [eligible, trimmed]);

  function save(term: string) {
    const next = saveSearchHistory(term, readRecentSearches());
    writeRecentSearches(next);
    setHistory(next);
  }

  function navigate(term: string) {
    const normalized = term.trim();
    if ([...normalized].length < 2) return;
    save(normalized);
    window.location.assign(resultsPath(normalized));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate(trimmed);
  }

  function clearAll() {
    writeRecentSearches([]);
    setHistory([]);
  }

  function removeOne(term: string) {
    const next = history.filter((item) => item !== term);
    writeRecentSearches(next);
    setHistory(next);
  }

  return (
    <main
      className="search-discovery"
      id="main-content"
      data-search-hydrated={hydrated ? 'true' : 'false'}
      tabIndex={-1}
    >
      <div className="search-discovery__container">
        <h1 className="ui-visually-hidden">جستجو در دارومارکت</h1>
        <header className="search-discovery__header">
          <a className="search-discovery__back" href="/" aria-label="بازگشت به فروشگاه">
            <ArrowRight aria-hidden="true" />
          </a>
          <form className="search-discovery__form" onSubmit={submit} role="search">
            <label className="ui-visually-hidden" htmlFor="storefront-search">
              جستجو در دارومارکت
            </label>
            <input
              id="storefront-search"
              autoFocus
              ref={input}
              name="q"
              type="search"
              value={query}
              maxLength={200}
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder="جستجو بین محصولات دارومارکت"
              autoComplete="off"
            />
            {query && (
              <button
                className="search-discovery__clear"
                type="button"
                onClick={() => {
                  setQuery('');
                  input.current?.focus();
                }}
                aria-label="پاک کردن عبارت"
              >
                <X aria-hidden="true" />
              </button>
            )}
            <button
              className="search-discovery__submit"
              type="submit"
              disabled={!eligible}
              aria-label="جستجو"
            >
              <Search aria-hidden="true" />
            </button>
          </form>
        </header>

        {hasQuery ? (
          <section className="search-discovery__suggestions" aria-label="پیشنهادهای جستجو">
            {eligible ? (
              <ol className="search-discovery__results">
                <li>
                  <a
                    className="search-discovery__all"
                    href={resultsPath(trimmed)}
                    onClick={() => save(trimmed)}
                  >
                    <Search aria-hidden="true" />
                    <span>مشاهده همه نتایج برای «{trimmed}»</span>
                  </a>
                </li>
                {keywords
                  .filter((term) => term.trim() && term !== trimmed)
                  .map((term) => (
                    <li key={term}>
                      <a href={resultsPath(term)} onClick={() => save(term)}>
                        <Search aria-hidden="true" />
                        <span>{term}</span>
                        <ArrowUpRight aria-hidden="true" className="search-discovery__open-icon" />
                      </a>
                    </li>
                  ))}
              </ol>
            ) : (
              <p className="search-discovery__hint">
                برای مشاهده پیشنهادها حداقل دو حرف وارد کنید.
              </p>
            )}
            {suggestionsLoading && (
              <p className="search-discovery__hint" role="status">
                در حال دریافت پیشنهادها…
              </p>
            )}
            {current?.status === 'error' && (
              <p className="search-discovery__hint" role="status">
                پیشنهادها دریافت نشد؛ جستجوی عبارت همچنان امکان‌پذیر است.
              </p>
            )}
            {current?.status === 'ready' && !keywords.length && (
              <p className="search-discovery__hint">
                پیشنهاد دیگری پیدا نشد؛ می‌توانید همه نتایج را ببینید.
              </p>
            )}
          </section>
        ) : (
          <div className="search-discovery__explore">
            {history.length > 0 && (
              <section className="search-discovery__section" aria-label="جستجوهای اخیر">
                <div className="search-discovery__heading">
                  <h2>جستجوهای اخیر</h2>
                  <button type="button" onClick={clearAll} aria-label="پاک کردن تمام جستجوهای اخیر">
                    <Trash2 aria-hidden="true" /> پاک کردن همه
                  </button>
                </div>
                <ul className="search-discovery__chips">
                  {history.map((term) => (
                    <li key={term} className="search-discovery__history-chip">
                      <a href={resultsPath(term)} onClick={() => save(term)}>
                        <Clock3 aria-hidden="true" />
                        {term}
                      </a>
                      <button
                        type="button"
                        onClick={() => removeOne(term)}
                        aria-label={'حذف «' + term + '» از تاریخچه'}
                      >
                        <X aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="search-discovery__section" aria-label="جستجوهای پرطرفدار">
              <div className="search-discovery__heading">
                <h2>جستجوهای پرطرفدار</h2>
                <details className="search-discovery__source">
                  <summary aria-label="درباره جستجوهای پیشنهادی">درباره پیشنهادها</summary>
                  <p>
                    این واژه‌ها براساس دسته‌بندی محصولات پیشنهاد شده‌اند، نه تعداد جستجوهای کاربران.
                  </p>
                </details>
              </div>
              {popular.length > 0 ? (
                <ul className="search-discovery__chips">
                  {popular.map((term) => (
                    <li key={term}>
                      <a href={resultsPath(term)} onClick={() => save(term)}>
                        <TrendingUp aria-hidden="true" />
                        {term}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="search-discovery__hint" role="status">
                  {popularStatus === 'loading'
                    ? 'در حال دریافت جستجوهای پیشنهادی…'
                    : 'فعلاً پیشنهادی در دسترس نیست.'}
                </p>
              )}
            </section>

            <section className="search-discovery__section" aria-label="خرید از دسته‌بندی‌ها">
              <div className="search-discovery__heading">
                <h2>خرید از دسته‌بندی‌ها</h2>
                <a href="/categories">مشاهده همه دسته‌بندی‌ها</a>
              </div>
              <div className="search-discovery__categories">
                {categories.map((category, index) => (
                  <a key={category.id} className="search-discovery__category" href={category.path}>
                    <CategoryDiscoveryMedia
                      key={category.media?.assetId ?? category.id}
                      category={category}
                      primary={index < 3}
                    />
                    <span>{category.name}</span>
                  </a>
                ))}
              </div>
              {!categories.length && (
                <a className="search-discovery__hint" href="/categories">
                  مشاهده دسته‌بندی‌های فروشگاه
                </a>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
