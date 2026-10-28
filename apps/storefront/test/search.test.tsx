import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { components } from '@daromarket/api-client';
import { SearchResults } from '../src/search/SearchResults.js';
import { productDiscoveryCategory } from './product-discovery.fixture.js';

type SearchPage = components['schemas']['SearchPage'];

await test('Search route uses CSR for results while preserving validated noindex URLs', () => {
  const page = readFileSync('app/search/page.tsx', 'utf8');
  assert.match(page, /<SearchResultsClient value={value} \/>/);
  assert.match(page, /robots: \{ index: false, follow: true \}/);
  assert.match(page, /await input\(props\)/);
  assert.match(page, /permanentRedirect\('\/search\/discover'\)/);
  assert.match(page, /Object\.keys\(params\)\.every\(\(key\) => key === 'q'\)/);
  assert.doesNotMatch(page, /serverCommerceClient|storefront\.search\.products|<SearchResults\b/);
});

const base: SearchPage = {
  items: productDiscoveryCategory.items.slice(0, 2),
  pageInfo: { page: 1, pageSize: 24, total: 26, pageCount: 2 },
  evaluatedAt: productDiscoveryCategory.evaluatedAt,
  query: 'ويتامين',
  normalizedQuery: 'ویتامین',
  queryState: 'results',
  facets: [],
  brandFacet: {
    values: [
      { brandId: 'brand', name: 'Example Brand', count: 20 },
      { brandId: 'brand-2', name: 'برند دوم', count: 6 },
    ],
  },
  categoryFacet: {
    values: [
      { categoryId: 'category', name: 'مکمل', count: 18 },
      { categoryId: 'category-2', name: 'مراقبت پوست', count: 8 },
    ],
  },
  priceFacet: { minIrr: '10000', maxIrr: '9000000' },
  availabilityFacet: { inStockCount: 19 },
};

const render = (
  data: SearchPage,
  sort: '' | 'priceAsc' | 'priceDesc' | 'newest' | 'bestSelling' = '',
  brandId = '',
) =>
  renderToStaticMarkup(
    createElement(SearchResults, { data, requestId: 'req-search-test', sort, brandId }),
  );

await test('Search results reuse canonical ProductCard and preserve query pagination', () => {
  const html = render(base);
  assert.match(html, /۲۶ محصول مطابق جستجو و فیلترهای شما/);
  assert.match(html, /data-analytics-click-secondary="search_result_click"/);
  assert.match(html, /data-analytics-context="search"/);
  assert.match(html, /class="product-card"/);
  assert.match(html, /۱٬۲۳۵/);
  assert.match(html, /تومان/);
  assert.match(html, /rel="next" href="\/search\?q=%D9%88/);
  assert.match(html, /%D9%8A%D8%AA%D8%A7%D9%85%D9%8A%D9%86&amp;page=2"/);
  assert.doesNotMatch(html, /autocomplete|suggest/);
  assert.match(html, /sort=bestSelling[^"]*">پرفروش‌ترین/);
  assert.match(html, /sort=newest[^"]*">جدیدترین/);
  assert.match(html, /aria-label="فیلتر برند"/);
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
  assert.match(html, /aria-current="true">گران‌ترین/);
  assert.match(html, /href="\/search\?q=%D9%88[^"]*">پیش‌فرض/);
  assert.match(html, /sort=priceAsc/);
  assert.match(html, /rel="prev" href="[^"]*sort=priceDesc/);
  assert.match(html, /rel="next" href="[^"]*sort=priceDesc[^"]*page=3/);
});

await test('Search Brand facet preserves query, sort and pagination state', () => {
  const html = render(
    {
      ...base,
      pageInfo: { page: 2, pageSize: 24, total: 20, pageCount: 2 },
    },
    'priceDesc',
    'brand',
  );
  assert.match(html, /aria-label="فیلتر برند"/);
  assert.match(html, /aria-current="true">Example Brand \(۲۰\)/);
  assert.match(html, /href="[^"]*q=%D9%88[^"]*sort=priceDesc">حذف فیلتر برند/);
  assert.match(html, /brandId=brand-2/);
  assert.match(html, /href="[^"]*brandId=brand[^"]*">پیش‌فرض/);
  assert.match(html, /rel="prev" href="[^"]*brandId=brand[^"]*sort=priceDesc/);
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
  assert.match(html, /دنبال چه محصولی هستید؟/);
  assert.match(html, /href="\/"/);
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
  assert.doesNotMatch(html, /حذف همه فیلترها/);
  assert.match(html, /href="\/categories">مرور دسته‌بندی‌های محصولات/);
});

await test('Search Brand facet preserves query, sort and pagination state', () => {
  const html = render(
    { ...base, pageInfo: { page: 2, pageSize: 24, total: 20, pageCount: 3 } },
    'priceDesc',
    'brand',
  );
  assert.match(html, /aria-current="true">Example Brand \(۲۰\)/);
  assert.match(html, /حذف فیلتر برند/);
  assert.match(html, /brandId=brand-2/);
  assert.match(html, /href="[^"]*brandId=brand[^"]*">پیش‌فرض/);
  assert.match(html, /rel="prev" href="[^"]*brandId=brand[^"]*sort=priceDesc/);
  assert.match(html, /rel="next" href="[^"]*brandId=brand[^"]*sort=priceDesc[^"]*page=3/);
});

await test('Search filtered no-results keeps Brand recovery control', () => {
  const html = render(
    {
      ...base,
      items: [],
      pageInfo: { page: 1, pageSize: 24, total: 0, pageCount: 0 },
      queryState: 'no_results',
    },
    '',
    'brand',
  );
  assert.match(html, /با فیلترهای فعلی/);
  assert.match(html, /حذف همه فیلترها/);
  assert.match(html, /aria-current="true">Example Brand \(۲۰\)/);
});

await test('Search shows in-stock facet without exposing the deferred price range UI', () => {
  const html = render(base);
  assert.doesNotMatch(html, /بازه نتایج:|حداقل قیمت \(تومان\)|حداکثر قیمت \(تومان\)/);
  assert.match(html, /۱۹ محصول/);
  assert.match(html, /فیلتر و مرتب‌سازی/);
});
