'use client';

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from 'react';
import { Search } from 'lucide-react';
import type { components } from '@daromarket/api-client';
import { browserCommerceClient } from '../commerce/browser.ts';

type Suggestions = components['schemas']['SearchSuggestionsView'];
type Suggestion = components['schemas']['SearchSuggestion'];
type SuggestionKind = 'keyword' | 'brand' | 'top' | 'all';

type Entry = Suggestion & {
  kind: SuggestionKind;
  optionId: string;
};

type SuggestionRequest = {
  query: string;
  status: 'loading' | 'ready' | 'error';
  data: Suggestions | null;
};

const labels: Record<SuggestionKind, string> = {
  keyword: 'پیشنهادهای جستجو',
  brand: 'برندهای مرتبط',
  top: 'جستجوهای پیشنهادی',
  all: 'مشاهده نتایج',
};

function flattened(value: Suggestions | null, top: string[], query: string, id: string): Entry[] {
  const destination = (term: string) => '/search?q=' + encodeURIComponent(term);
  const items: Array<{ kind: SuggestionKind; id: string; label: string; path: string }> = [];
  if ([...query].length >= 2) {
    items.push({
      kind: 'all',
      id: 'all',
      label: 'مشاهده همه نتایج برای «' + query + '»',
      path: destination(query),
    });
    for (const keyword of value?.keywords ?? []) {
      items.push({
        kind: 'keyword',
        id: 'keyword:' + keyword,
        label: keyword,
        path: destination(keyword),
      });
    }
    for (const brand of value?.brands ?? []) items.push({ ...brand, kind: 'brand' });
  }
  for (const keyword of top) {
    if (!items.some((item) => item.label === keyword)) {
      items.push({ kind: 'top', id: 'top:' + keyword, label: keyword, path: destination(keyword) });
    }
  }
  return items.map((item, index) => ({ ...item, optionId: id + '-option-' + index }));
}

export function HeaderSearch({ initialQuery = '' }: { initialQuery?: string }) {
  const listId = useId();
  const formId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [manuallyOpen, setManuallyOpen] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [focused, setFocused] = useState(false);
  const [suggestionRequest, setSuggestionRequest] = useState<SuggestionRequest | null>(null);
  const [topKeywords, setTopKeywords] = useState<string[]>([]);
  const [topStatus, setTopStatus] = useState<'idle' | 'loading' | 'ready'>('idle');
  const [activeIndex, setActiveIndex] = useState(-1);

  // Keep a focused search usable even when the user scrolls back above the compact threshold.
  const mobileExpanded = scrolled || manuallyOpen || focused || query.length > 0;
  const normalizedInput = query.trim();
  const eligible = [...normalizedInput].length >= 2;
  // Never display results or errors returned for a previous input, even while a new
  // request is debouncing or an aborted response settles after the input changes.
  const currentRequest = suggestionRequest?.query === normalizedInput ? suggestionRequest : null;
  const suggestions = currentRequest?.status === 'ready' ? currentRequest.data : null;
  const loading = eligible && (!currentRequest || currentRequest.status === 'loading');
  const failed = currentRequest?.status === 'error';
  const entries = useMemo(
    () => flattened(suggestions, topKeywords, normalizedInput, listId),
    [listId, normalizedInput, suggestions, topKeywords],
  );
  const open = focused;
  const active = activeIndex >= 0 ? entries[activeIndex] : undefined;

  useEffect(() => {
    let frame = 0;
    let timer = 0;
    let lastY = window.scrollY;
    let userActivity = false;
    const markActivity = () => {
      userActivity = true;
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key))
        markActivity();
    };
    const syncScroll = () => {
      frame = 0;
      const y = window.scrollY;
      const delta = Math.abs(y - lastY);
      lastY = y;
      if (!userActivity || delta < 4) return;
      setScrolled((current) => y > (current ? 64 : 96));
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setScrolled(false), 3000);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(syncScroll);
    };
    // Restored scroll on reload is not a new interaction. Focus/query keep the
    // expanded state independently, even after the scroll timer expires.
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', markActivity, { passive: true });
    window.addEventListener('touchmove', markActivity, { passive: true });
    window.addEventListener('pointerdown', markActivity, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', markActivity);
      window.removeEventListener('touchmove', markActivity);
      window.removeEventListener('pointerdown', markActivity);
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    if (manuallyOpen) inputRef.current?.focus();
  }, [manuallyOpen]);

  useEffect(() => {
    if (!focused || topStatus !== 'idle') return;
    // This one-time request must survive focus/blur and status transitions.
    setTopStatus('loading');
    browserCommerceClient()
      .request('storefront.search.topKeywords', {})
      .then((response) => {
        setTopKeywords(response.body.keywords);
        setTopStatus('ready');
      })
      .catch(() => setTopStatus('ready'));
  }, [focused, topStatus]);

  useEffect(() => {
    setActiveIndex(-1);
    if (!eligible) {
      setSuggestionRequest(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSuggestionRequest({ query: normalizedInput, status: 'loading', data: null });
      browserCommerceClient()
        .request('storefront.search.suggestions', {
          query: { q: normalizedInput, limitPerKind: 4 },
          signal: controller.signal,
        })
        .then((response) => {
          if (controller.signal.aborted) return;
          setSuggestionRequest({ query: normalizedInput, status: 'ready', data: response.body });
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setSuggestionRequest({ query: normalizedInput, status: 'error', data: null });
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [eligible, normalizedInput]);

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setFocused(false);
      setManuallyOpen(false);
      event.currentTarget.blur();
      return;
    }
    if (!open || !entries.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % entries.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => (current <= 0 ? entries.length - 1 : current - 1));
    } else if (event.key === 'Enter' && active) {
      event.preventDefault();
      window.location.assign(active.path);
    }
  }

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    const next = event.relatedTarget;
    if (next instanceof Node && wrapperRef.current?.contains(next)) return;
    setFocused(false);
    setActiveIndex(-1);
    setManuallyOpen(false);
  }

  return (
    <div
      className="shell-search-wrap"
      data-mobile-expanded={mobileExpanded ? 'true' : 'false'}
      ref={wrapperRef}
      onFocus={(event) => {
        // Merely tabbing to the closed mobile trigger must not hide that trigger.
        if (!event.target.classList.contains('shell-search__mobile-trigger')) setFocused(true);
      }}
      onBlur={onBlur}
    >
      <button
        className="shell-search__mobile-trigger"
        type="button"
        aria-label="بازکردن جستجوی محصولات"
        aria-expanded={mobileExpanded}
        aria-controls={formId}
        tabIndex={mobileExpanded ? -1 : undefined}
        onClick={() => setManuallyOpen(true)}
      >
        <Search aria-hidden="true" />
      </button>
      <form id={formId} className="shell-search" role="search" action="/search" method="get">
        <label className="ui-visually-hidden" htmlFor="storefront-search">
          جستجوی محصولات
        </label>
        <span className="shell-search__icon" aria-hidden="true">
          <Search aria-hidden="true" />
        </span>
        <input
          id="storefront-search"
          ref={inputRef}
          name="q"
          type="search"
          maxLength={200}
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={onKeyDown}
          placeholder="جستجو در دارومارکت"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={active?.optionId}
        />
        <button type="submit" aria-label="جستجو">
          <Search aria-hidden="true" />
          <span>جستجو</span>
        </button>
      </form>

      {open && (
        <div
          className="shell-search-suggestions"
          id={listId}
          role="listbox"
          aria-label="پیشنهادهای جستجو"
        >
          {eligible && loading && <p role="status">در حال دریافت پیشنهادها…</p>}
          {eligible && failed && (
            <p role="status">پیشنهادها در دسترس نیستند؛ جستجوی کامل همچنان امکان‌پذیر است.</p>
          )}
          {(['all', 'keyword', 'brand', 'top'] as const).map((kind) => {
            const group = entries.filter((entry) => entry.kind === kind);
            if (!group.length) return null;
            return (
              <section
                className="shell-search-suggestions__group"
                key={kind}
                aria-label={labels[kind]}
              >
                {kind !== 'all' && <strong>{labels[kind]}</strong>}
                {group.map((entry) => {
                  const index = entries.indexOf(entry);
                  return (
                    <a
                      key={entry.id}
                      id={entry.optionId}
                      role="option"
                      aria-selected={index === activeIndex}
                      className={
                        [
                          index === activeIndex ? 'is-active' : '',
                          kind === 'all' ? 'shell-search-suggestions__all' : '',
                        ]
                          .filter(Boolean)
                          .join(' ') || undefined
                      }
                      href={entry.path}
                      onMouseEnter={() => setActiveIndex(index)}
                    >
                      {entry.label}
                    </a>
                  );
                })}
              </section>
            );
          })}
          {entries.length === 0 && !loading && <p role="status">جستجوی پیشنهادی در دسترس نیست.</p>}
        </div>
      )}
    </div>
  );
}
