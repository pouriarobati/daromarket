import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CategoryContent } from '../src/CommerceDocument.js';
import { productDiscoveryCategory } from './product-discovery.fixture.js';

const render = (
  data: typeof productDiscoveryCategory,
  sort: '' | 'priceAsc' | 'priceDesc' | 'newest' | 'bestSelling' = '',
  brandId = '',
  minPriceToman = '',
  maxPriceToman = '',
  inStockOnly = false,
) =>
  renderToStaticMarkup(
    createElement(CategoryContent, {
      data,
      requestId: 'req-plp-test',
      sort,
      brandId,
      minPriceToman,
      maxPriceToman,
      inStockOnly,
    }),
  );

await test('PLP renders localized count and explicit current pagination state', () => {
  const html = render({
    ...productDiscoveryCategory,
    pageInfo: { page: 2, pageSize: 24, total: 125, pageCount: 4 },
  });
  assert.match(html, /۱۲۵ محصول/);
  assert.match(html, /class="progressive-pagination"/);
  assert.match(html, /نمایش محصولات بیشتر/);
  assert.match(html, /rel="prev" href="\/category\/"/);
  assert.match(html, /rel="next" href="\/category\/\?page=3"/);
  assert.equal((html.match(/<h1/g) ?? []).length, 1);
});

await test('PLP price sort is explicit and pagination preserves applied sort', () => {
  const html = render(
    {
      ...productDiscoveryCategory,
      pageInfo: { page: 2, pageSize: 24, total: 125, pageCount: 4 },
    },
    'priceAsc',
  );
  assert.match(html, /aria-label="مرتب‌سازی محصولات"/);
  assert.match(html, /aria-current="true">ارزان‌ترین/);
  assert.match(html, /href="\/category\/">پیش‌فرض/);
  assert.match(html, /href="\/category\/\?sort=priceDesc">گران‌ترین/);
  assert.match(html, /href="\/category\/\?sort=newest">جدیدترین/);
  assert.match(html, /href="\/category\/\?sort=bestSelling">پرفروش‌ترین/);
  assert.match(html, /rel="prev" href="\/category\/\?sort=priceAsc"/);
  assert.match(html, /rel="next" href="\/category\/\?sort=priceAsc&amp;page=3"/);
});

await test('PLP omits pagination for a single page', () => {
  const html = render({
    ...productDiscoveryCategory,
    pageInfo: { page: 1, pageSize: 24, total: 5, pageCount: 1 },
  });
  assert.doesNotMatch(html, /aria-label="صفحه‌بندی"/);
  assert.match(html, /class="product-grid"/);
});

await test('PLP empty category is distinct from a product grid', () => {
  const html = render({
    ...productDiscoveryCategory,
    items: [],
    pageInfo: { page: 1, pageSize: 24, total: 0, pageCount: 0 },
  });
  assert.match(html, /۰ محصول/);
  assert.match(html, /id="plp-empty-heading">محصولی برای نمایش نیست/);
  assert.match(html, /هنوز محصول فعالی در این کتگوری وجود ندارد/);
  assert.doesNotMatch(html, /class="product-grid"/);
  assert.doesNotMatch(html, /aria-label="صفحه‌بندی"/);
});

await test('PLP Brand facet preserves sort and pagination URL state', () => {
  const html = render(
    {
      ...productDiscoveryCategory,
      pageInfo: { page: 2, pageSize: 24, total: 25, pageCount: 3 },
    },
    'priceAsc',
    'brand',
  );
  assert.match(html, /aria-label="فیلتر برند"/);
  assert.match(html, /aria-current="true">Example Brand \(۱\)/);
  assert.match(html, /href="\/category\/\?sort=priceAsc">حذف فیلتر برند/);
  assert.match(html, /brandId=brand-2&amp;sort=priceAsc/);
  assert.match(html, /href="\/category\/\?brandId=brand">پیش‌فرض/);
  assert.match(html, /rel="prev" href="\/category\/\?brandId=brand&amp;sort=priceAsc"/);
  assert.match(html, /rel="next" href="[^"]*brandId=brand[^"]*sort=priceAsc[^"]*page=3/);
});

await test('PLP filtered zero state keeps Brand recovery controls', () => {
  const html = render(
    {
      ...productDiscoveryCategory,
      items: [],
      pageInfo: { page: 1, pageSize: 24, total: 0, pageCount: 0 },
    },
    '',
    'brand',
  );
  assert.match(html, /محصولی با فیلترهای فعلی در این کتگوری پیدا نشد/);
  assert.match(html, /حذف فیلتر برند/);
  assert.match(html, /aria-current="true">Example Brand \(۱\)/);
});

await test('PLP commerce facets preserve deterministic URL state and expose authoritative counts', () => {
  const html = render(productDiscoveryCategory, 'newest', 'brand', '1000', '500000', true);
  assert.doesNotMatch(html, /بازه نتایج:|حداقل قیمت \(تومان\)|حداکثر قیمت \(تومان\)/);
  assert.match(html, /۳ محصول/);
  assert.match(html, /name="minPriceToman"[^>]*value="1000"/);
  assert.match(html, /name="maxPriceToman"[^>]*value="500000"/);
  assert.match(html, /name="availability"[^>]*checked=""[^>]*value="inStock"/);
  assert.match(html, /brandId=brand/);
  assert.match(html, /minPriceToman=1000/);
  assert.match(html, /maxPriceToman=500000/);
  assert.match(html, /availability=inStock/);
  assert.match(html, /sort=newest/);
  assert.match(html, /پاک کردن همه/);
});
