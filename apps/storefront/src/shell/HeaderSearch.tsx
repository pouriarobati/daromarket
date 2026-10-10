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
  const [suggestions, setSuggestions] = useState<Suggestions | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const mobileExpanded = scrolled || manuallyOpen;
  const normalizedInput = query.trim();
  const eligible = [...normalizedInput].length >= 2;
  const entries = useMemo(() => flattened(suggestions, listId), [listId, suggestions]);
  const open = focused && eligible;
  const active = activeIndex >= 0 ? entries[activeIndex] : undefined;

  useEffect(() => {
    const syncScroll = () =>
      setScrolled((current) => {
        const next = window.scrollY > 88;
        return current === next ? current : next;
      });
    syncScroll();
    window.addEventListener('scroll', syncScroll, { passive: true });
    return () => window.removeEventListener('scroll', syncScroll);
  }, []);

  useEffect(() => {
    if (manuallyOpen) inputRef.current?.focus();
  }, [manuallyOpen]);

  useEffect(() => {
    if (!eligible) {
      setSuggestions(null);
      setLoading(false);
      setFailed(false);
      setActiveIndex(-1);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setFailed(false);
      browserCommerceClient()
        .request('storefront.search.suggestions', {
          query: { q: normalizedInput, limitPerKind: 4 },
          signal: controller.signal,
        })
        .then((response) => {
          setSuggestions(response.body);
          setActiveIndex(-1);
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setSuggestions(null);
          setFailed(true);
          setActiveIndex(-1);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [eligible, normalizedInput]);

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open) return;
    if (event.key === 'Escape') {
      setFocused(false);
      if (!scrolled) setManuallyOpen(false);
      event.currentTarget.blur();
      return;
    }
    if (!entries.length) return;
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
    if (!scrolled) setManuallyOpen(false);
  }

  return (
    <div
      className="shell-search-wrap"
      data-mobile-expanded={mobileExpanded ? 'true' : 'false'}
      ref={wrapperRef}
      onFocus={() => setFocused(true)}
      onBlur={onBlur}
    >
      <button
        className="shell-search__mobile-trigger"
        type="button"
        aria-label="بازکردن جستجوی محصولات"
        aria-expanded={mobileExpanded}
        aria-controls={formId}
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
          placeholder="جستجو در دارومارکت…"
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
