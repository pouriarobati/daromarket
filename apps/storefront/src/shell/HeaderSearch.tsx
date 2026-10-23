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
type SuggestionKind = 'product' | 'category' | 'brand';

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
  product: 'محصولات',
  category: 'دسته‌بندی‌ها',
  brand: 'برندها',
};

function flattened(value: Suggestions | null, id: string): Entry[] {
  if (!value) return [];
  const groups: Array<[SuggestionKind, Suggestion[]]> = [
    ['product', value.products],
    ['category', value.categories],
    ['brand', value.brands],
  ];
  let index = 0;
  return groups.flatMap(([kind, items]) =>
    items.map((item) => ({
      ...item,
      kind,
      optionId: `${id}-option-${index++}`,
    })),
  );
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
  const entries = useMemo(() => flattened(suggestions, listId), [listId, suggestions]);
  const open = focused && eligible;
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
          {loading && <p role="status">در حال دریافت پیشنهادها…</p>}
          {!loading && failed && (
            <p role="status">دریافت پیشنهادها انجام نشد؛ جستجوی کامل همچنان در دسترس است.</p>
          )}
          {!loading && !failed && suggestions && entries.length === 0 && (
            <p role="status">پیشنهادی پیدا نشد؛ برای جستجوی کامل Enter را بزنید.</p>
          )}
          {!loading &&
            !failed &&
            suggestions &&
            (
              [
                ['product', suggestions.products],
                ['category', suggestions.categories],
                ['brand', suggestions.brands],
              ] as const
            ).map(([kind, items]) =>
              items.length ? (
                <section
                  className="shell-search-suggestions__group"
                  key={kind}
                  aria-label={labels[kind]}
                >
                  <strong>{labels[kind]}</strong>
                  {items.map((item) => {
                    const entry = entries.find(
                      (candidate) => candidate.kind === kind && candidate.id === item.id,
                    );
                    const index = entry ? entries.indexOf(entry) : -1;
                    return (
                      <a
                        key={item.id}
                        id={entry?.optionId}
                        role="option"
                        aria-selected={index === activeIndex}
                        className={index === activeIndex ? 'is-active' : undefined}
                        href={item.path}
                        onMouseEnter={() => setActiveIndex(index)}
                      >
                        {item.label}
                      </a>
                    );
                  })}
                </section>
              ) : null,
            )}
          {!loading && eligible && (
            <a
              className="shell-search-suggestions__all"
              href={`/search?q=${encodeURIComponent(normalizedInput)}`}
            >
              مشاهده همه نتایج برای «{normalizedInput}»
            </a>
          )}
        </div>
      )}
    </div>
  );
}
