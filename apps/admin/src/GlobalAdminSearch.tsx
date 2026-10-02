import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { useNavigate } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from './api.js';
import './global-admin-search.css';

type S = components['schemas'];

type QuickRoute = {
  to: string;
  label: string;
  capabilities?: string[];
};

type SearchResult = {
  key: string;
  label: string;
  meta: string;
  to: string;
  kind: 'page' | 'product' | 'sku' | 'brand' | 'order' | 'customer';
};

type Props = {
  capabilities: string[];
  routes: QuickRoute[];
};

const kindLabel: Record<SearchResult['kind'], string> = {
  page: 'صفحه',
  product: 'محصول',
  sku: 'SKU',
  brand: 'برند',
  order: 'سفارش',
  customer: 'مشتری',
};
function normalized(value: string) {
  return value.trim().toLocaleLowerCase('fa-IR');
}

export function GlobalAdminSearch({ capabilities, routes }: Props) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef(0);
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const availableRoutes = useMemo(
    () =>
      routes.filter((route) =>
        (route.capabilities ?? []).every((code) => capabilities.includes(code)),
      ),
    [capabilities, routes],
  );

  const routeResults = useMemo(() => {
    const value = normalized(query);
    if (!value) return [] as SearchResult[];
    return availableRoutes
      .filter((route) => normalized(route.label).includes(value))
      .slice(0, 5)
      .map((route) => ({
        key: 'page:' + route.to,
        label: route.label,
        meta: 'رفتن به بخش مدیریت',
        to: route.to,
        kind: 'page' as const,
      }));
  }, [availableRoutes, query]);

  const results = [...routeResults, ...remoteResults].slice(0, 18);
  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(true);
        inputRef.current?.focus();
        inputRef.current?.select();
      }
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    setActiveIndex(0);
    const value = query.trim();
    if (value.length < 2) {
      requestRef.current += 1;
      setRemoteResults([]);
      setLoading(false);
      return;
    }

    const requestId = ++requestRef.current;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void searchEntities(value)
        .then((items) => {
          if (requestRef.current === requestId) setRemoteResults(items);
        })
        .finally(() => {
          if (requestRef.current === requestId) setLoading(false);
        });
    }, 220);

    return () => window.clearTimeout(timer);
  }, [query, capabilities]);

  async function searchEntities(value: string): Promise<SearchResult[]> {
    const tasks: Promise<SearchResult[]>[] = [];
    if (capabilities.includes('catalog.product.read')) {
      tasks.push(
        api.call('admin.product.list', { query: { q: value, limit: 5 } }).then((page) =>
          page.items.map((item: S['ProductAdmin']) => ({
            key: 'product:' + item.id,
            label: item.title,
            meta: 'محصول',
            to: '/products/' + item.id,
            kind: 'product' as const,
          })),
        ),
      );
    }

    if (capabilities.includes('catalog.brand.read')) {
      tasks.push(
        api.call('admin.brand.list', { query: { q: value, limit: 5 } }).then((page) =>
          page.items.map((item: S['BrandAdmin']) => ({
            key: 'brand:' + item.id,
            label: item.name,
            meta: 'برند',
            to: '/catalog/brands/' + item.id,
            kind: 'brand' as const,
          })),
        ),
      );
    }

    if (capabilities.includes('order.read')) {
      tasks.push(
        api.call('admin.order.list', { query: { q: value, limit: 5 } }).then((page) =>
          page.items.map((item: S['OrderAdmin']) => ({
            key: 'order:' + item.id,
            label: 'سفارش ' + item.orderNumber,
            meta: item.customerName || item.customerPhone || item.status,
            to: '/orders/' + item.id,
            kind: 'order' as const,
          })),
        ),
      );
    }
    if (capabilities.includes('customer.read')) {
      tasks.push(
        api.call('admin.customer.list', { query: { q: value, limit: 5 } }).then((page) =>
          page.items.map((item: S['CustomerSummaryAdmin']) => ({
            key: 'customer:' + item.id,
            label: item.displayName || item.contactHint || 'مشتری ' + item.id.slice(0, 8),
            meta: item.contactHint || item.status,
            to: '/customers/' + item.id,
            kind: 'customer' as const,
          })),
        ),
      );
    }

    if (capabilities.includes('pricing.read')) {
      tasks.push(
        api.call('admin.pricing.control', { query: { q: value, limit: 5 } }).then((page) =>
          page.items.map((item: S['PricingControlItem']) => ({
            key: 'sku:' + item.skuId,
            label: item.skuCode,
            meta: item.productTitle,
            to: '/products/' + item.productId,
            kind: 'sku' as const,
          })),
        ),
      );
    }

    const settled = await Promise.allSettled(tasks);
    return settled.flatMap((item) => (item.status === 'fulfilled' ? item.value : []));
  }

  function choose(result: SearchResult) {
    setOpen(false);
    setQuery('');
    setRemoteResults([]);
    void navigate(result.to);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = results[activeIndex] ?? results[0];
    if (target) choose(target);
  }

  function onInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (!results.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((value) => (value + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((value) => (value - 1 + results.length) % results.length);
    }
  }

  return (
    <div className="global-admin-search">
      <form className="admin-command-search" role="search" onSubmit={submit}>
        <span className="admin-command-search__icon" aria-hidden="true">
          ⌕
        </span>
        <input
          ref={inputRef}
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={onInputKeyDown}
          placeholder="جست‌وجوی محصول، SKU، سفارش، مشتری، برند یا صفحه…"
          aria-label="جست‌وجوی سراسری پنل"
          aria-expanded={open && Boolean(query.trim())}
          aria-controls="admin-global-search-results"
          autoComplete="off"
        />
        <kbd>Ctrl K</kbd>
        <button type="submit" aria-label="باز کردن نتیجه انتخاب‌شده">
          ↵
        </button>
      </form>
      {open && query.trim() && (
        <div
          id="admin-global-search-results"
          className="global-admin-search__panel"
          role="listbox"
          aria-label="نتایج جست‌وجوی پنل"
        >
          <div className="global-admin-search__header">
            <span>{loading ? 'در حال جست‌وجو…' : 'نتایج'}</span>
            <small>↑↓ انتخاب · Enter باز کردن · Esc بستن</small>
          </div>
          {results.length ? (
            <div className="global-admin-search__results">
              {results.map((result, index) => (
                <button
                  key={result.key}
                  type="button"
                  role="option"
                  aria-selected={index === activeIndex}
                  className={index === activeIndex ? 'is-active' : ''}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(result)}
                >
                  <span className="global-admin-search__kind">{kindLabel[result.kind]}</span>
                  <span className="global-admin-search__copy">
                    <b>{result.label}</b>
                    <small>{result.meta}</small>
                  </span>
                  <span aria-hidden="true">←</span>
                </button>
              ))}
            </div>
          ) : !loading ? (
            <p className="global-admin-search__empty">
              نتیجه‌ای پیدا نشد. برای جست‌وجوی موجودیت‌ها حداقل دو کاراکتر وارد کنید.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
