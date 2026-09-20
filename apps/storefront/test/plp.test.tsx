import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CategoryContent } from '../src/CommerceDocument.js';
import { productDiscoveryCategory } from './product-discovery.fixture.js';

const render = (data: typeof productDiscoveryCategory) =>
  renderToStaticMarkup(
    createElement(CategoryContent, {
      data,
      requestId: 'req-plp-test',
    }),
  );

await test('PLP renders localized count and explicit current pagination state', () => {
  const html = render({
    ...productDiscoveryCategory,
    pageInfo: { page: 2, pageSize: 24, total: 125, pageCount: 4 },
  });
  assert.match(html, /۱۲۵ محصول/);
  assert.match(html, /aria-current="page">صفحه ۲ از ۴/);
  assert.match(html, /rel="prev" href="\/category\/"/);
  assert.match(html, /rel="next" href="\/category\/\?page=3"/);
  assert.equal((html.match(/<h1/g) ?? []).length, 1);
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
  assert.match(html, /هنوز محصول منتشرشده‌ای در این دسته‌بندی وجود ندارد/);
  assert.doesNotMatch(html, /class="product-grid"/);
  assert.doesNotMatch(html, /aria-label="صفحه‌بندی"/);
});
