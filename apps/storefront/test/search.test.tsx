import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { components } from '@daromarket/api-client';
import { SearchResults } from '../src/search/SearchResults.js';
import { productDiscoveryCategory } from './product-discovery.fixture.js';

type SearchPage = components['schemas']['SearchPage'];

const base: SearchPage = {
  items: productDiscoveryCategory.items.slice(0, 2),
  pageInfo: { page: 1, pageSize: 24, total: 26, pageCount: 2 },
  evaluatedAt: productDiscoveryCategory.evaluatedAt,
  query: 'ويتامين',
  normalizedQuery: 'ویتامین',
  queryState: 'results',
  facets: [],
};

const render = (data: SearchPage, sort: '' | 'priceAsc' | 'priceDesc' = '') =>
  renderToStaticMarkup(createElement(SearchResults, { data, requestId: 'req-search-test', sort }));

await test('Search results reuse canonical ProductCard and preserve query pagination', () => {
  const html = render(base);
  assert.match(html, /۲۶ محصول برای «ويتامين»/);
  assert.match(html, /class="product-card"/);
  assert.match(html, /۱٬۲۳۵/);
  assert.match(html, /تومان/);
  assert.match(html, /rel="next" href="\/search\?q=%D9%88/);
  assert.match(html, /%D9%8A%D8%AA%D8%A7%D9%85%D9%8A%D9%86&amp;page=2"/);
  assert.doesNotMatch(html, /autocomplete|suggest|پرفروش|فیلتر/);
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
});

await test('Search price sort preserves query and pagination state', () => {
  const html = render(
    {
      ...base,
      pageInfo: { page: 2, pageSize: 24, total: 50, pageCount: 3 },
    },
    'priceDesc',
  );
  assert.match(html, /aria-label="مرتب‌سازی محصولات"/);
  assert.match(html, /aria-current="true">قیمت: زیاد به کم/);
  assert.match(html, /href="\/search\?q=%D9%88[^"]*">پیش‌فرض/);
  assert.match(html, /sort=priceAsc/);
  assert.match(html, /rel="prev" href="[^"]*sort=priceDesc/);
  assert.match(html, /rel="next" href="[^"]*sort=priceDesc[^"]*page=3/);
});

await test('Search empty query has explicit recovery state without product grid', () => {
  const html = render({
    ...base,
    items: [],
    pageInfo: { page: 1, pageSize: 24, total: 0, pageCount: 0 },
    query: '',
    normalizedQuery: '',
    queryState: 'empty',
  });
  assert.match(html, /عبارت جستجو را وارد کنید/);
  assert.match(html, /href="\/#categories"/);
  assert.doesNotMatch(html, /class="product-grid"/);
});
await test('Search no-results preserves the user query and no pagination', () => {
  const html = render({
    ...base,
    items: [],
    pageInfo: { page: 1, pageSize: 24, total: 0, pageCount: 0 },
    query: 'دارومارکتناموجودzzq987',
    normalizedQuery: 'دارومارکتناموجودzzq987',
    queryState: 'no_results',
  });
  assert.match(html, /محصولی پیدا نشد/);
  assert.match(html, /دارومارکتناموجودzzq987/);
  assert.doesNotMatch(html, /صفحه‌بندی نتایج جستجو/);
  assert.doesNotMatch(html, /class="product-grid"/);
});
