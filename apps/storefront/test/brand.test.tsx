import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { components } from '@daromarket/api-client';
import { BrandContent } from '../src/CommerceDocument.js';
import { productDiscoveryCategory } from './product-discovery.fixture.js';

type BrandPage = components['schemas']['BrandPage'];

const base: BrandPage = {
  items: productDiscoveryCategory.items,
  pageInfo: productDiscoveryCategory.pageInfo,
  evaluatedAt: productDiscoveryCategory.evaluatedAt,
  brand: { id: '00000000-0000-4000-8000-000000000099', name: 'برند آزمایشی' },
  facets: [],
  priceFacet: productDiscoveryCategory.priceFacet,
  availabilityFacet: productDiscoveryCategory.availabilityFacet,
  seo: {
    ...productDiscoveryCategory.seo,
    path: '/brand/',
    canonicalPath: '/brand/',
    title: 'برند آزمایشی',
  },
};

const render = (
  data: BrandPage,
  sort: '' | 'priceAsc' | 'priceDesc' | 'newest' | 'bestSelling' = '',
  minPriceToman = '',
  maxPriceToman = '',
  inStockOnly = false,
) =>
  renderToStaticMarkup(
    createElement(BrandContent, {
      data,
      requestId: 'req-brand-test',
      sort,
      minPriceToman,
      maxPriceToman,
      inStockOnly,
    }),
  );

await test('Brand PLP renders authoritative identity, count and canonical ProductCards', () => {
  const html = render(base);
  assert.match(html, /<h1>برند آزمایشی<\/h1>/);
  assert.match(
    html,
    new RegExp(
      new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(base.pageInfo.total) +
        ' محصول',
    ),
  );
  assert.match(html, /class="product-card/);
  assert.doesNotMatch(html, /aria-label="مسیر صفحه"/);
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
});

await test('Brand price sort preserves listing URL state', () => {
  const html = render(
    {
      ...base,
      pageInfo: { page: 2, pageSize: 24, total: 50, pageCount: 3 },
    },
    'priceDesc',
  );
  assert.match(html, /aria-label="مرتب‌سازی محصولات"/);
  assert.match(html, /aria-current="true">گران‌ترین/);
  assert.match(html, /href="\/brand\/">پیش‌فرض/);
  assert.match(html, /href="\/brand\/\?sort=priceAsc">ارزان‌ترین/);
  assert.match(html, /href="\/brand\/\?sort=newest">جدیدترین/);
  assert.match(html, /href="\/brand\/\?sort=bestSelling">پرفروش‌ترین/);
  assert.match(html, /rel="prev" href="\/brand\/\?sort=priceDesc"/);
  assert.match(html, /rel="next" href="\/brand\/\?sort=priceDesc&amp;page=3"/);
});

await test('Brand empty state is explicit without a product grid or sort controls', () => {
  const html = render({
    ...base,
    items: [],
    pageInfo: { page: 1, pageSize: 24, total: 0, pageCount: 0 },
  });
  assert.match(html, /محصولی برای نمایش نیست/);
  assert.match(html, /هنوز محصول فعالی برای این برند وجود ندارد/);
  assert.doesNotMatch(html, /class="product-grid"/);
  assert.doesNotMatch(html, /aria-label="مرتب‌سازی محصولات"/);
});

await test('Brand PLP exposes price and availability facets without adding a brand filter', () => {
  const html = render(base, 'priceAsc', '2000', '', true);
  assert.doesNotMatch(html, /بازه نتایج:|حداقل قیمت \(تومان\)|حداکثر قیمت \(تومان\)/);
  assert.match(html, /۳ محصول/);
  assert.match(html, /minPriceToman=2000/);
  assert.match(html, /availability=inStock/);
  assert.match(html, /sort=priceAsc/);
  assert.doesNotMatch(html, /name="brandId"/);
});
