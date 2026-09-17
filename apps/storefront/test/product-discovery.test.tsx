import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { components } from '@daromarket/api-client';
import { ProductCard } from '../src/product-discovery/ProductCard.js';
import { formatTomanMoney, formatSellableToman } from '../src/product-discovery/money.js';

type S = components['schemas'];
const money = (minor: string): S['Money'] => ({ minor, currency: 'IRR', unit: 'rial', scale: 0 });
const invalidMoney = (value: object): S['Money'] => value as S['Money'];
const offer = (overrides: Partial<S['OfferView']> = {}): S['OfferView'] => ({
  skuId: 'sku',
  saleEligibilityStatus: 'approved',
  priceBasis: 'base_sellable',
  taxStatus: 'not_calculated',
  consumerPayable: null,
  purchasable: false,
  issues: [],
  selling: money('12350'),
  comparison: null,
  availability: 'available',
  evaluatedAt: '2026-09-17T00:00:00Z',
  ...overrides,
});
const card = (overrides: Partial<S['ProductCard']> = {}): S['ProductCard'] => ({
  id: 'product',
  title: 'محصول آزمایشی ZWNJ‌دار با نام کامل',
  path: '/product/',
  media: null,
  brand: null,
  offer: offer(),
  ...overrides,
});
const media = (overrides: Partial<S['MediaView']> = {}): S['MediaView'] => ({
  assetId: 'asset',
  manifestVersion: '1',
  alt: 'تصویر محصول آزمایشی',
  derivatives: [
    {
      profile: 'card-webp',
      url: 'https://cdn.example.test/product.webp',
      width: 480,
      height: 480,
      mimeType: 'image/webp',
    },
    {
      profile: 'card-jpeg',
      url: 'https://cdn.example.test/product.jpg',
      width: 480,
      height: 480,
      mimeType: 'image/jpeg',
    },
  ],
  ...overrides,
});

await test('money boundary converts exact IRR to Persian Toman without mutation or precision loss', () => {
  const large = money('90071992547409930');
  const before = structuredClone(large);
  assert.equal(formatTomanMoney(money('12350')), '۱٬۲۳۵');
  assert.equal(formatTomanMoney(money('1234')), '۱۲۳٫۴');
  assert.equal(formatTomanMoney(large), '۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳');
  assert.equal(formatTomanMoney(large), '۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳');
  assert.deepEqual(large, before);
  assert.equal(formatTomanMoney(money('0')), '۰');
});
await test('money boundary rejects invalid tuples and invalid sellable values', () => {
  assert.throws(() => formatSellableToman(money('0')));
  assert.throws(() => formatSellableToman(money('1234')));
  assert.throws(() =>
    formatTomanMoney(invalidMoney({ minor: '-10', currency: 'IRR', unit: 'rial', scale: 0 })),
  );
  assert.throws(() =>
    formatTomanMoney(invalidMoney({ minor: '100', currency: 'USD', unit: 'rial', scale: 0 })),
  );
  assert.throws(() =>
    formatTomanMoney(
      invalidMoney({
        minor: '100000000000000000000000000000000000000',
        currency: 'IRR',
        unit: 'rial',
        scale: 0,
      }),
    ),
  );
});

await test('ProductCard renders optional Brand and ready media with one canonical destination', () => {
  const html = renderToStaticMarkup(
    createElement(ProductCard, {
      product: card({ brand: { id: 'brand', name: 'Brand آزمایشی' }, media: media() }),
      primary: true,
    }),
  );
  assert.match(html, /Brand آزمایشی/);
  assert.match(html, /<picture/);
  assert.match(html, /loading="eager"/);
  assert.match(html, /fetchPriority="high"/);
  assert.match(html, /alt=""/);
  assert.equal((html.match(/href="\/product\/"/g) ?? []).length, 1);
  assert.match(html, /<h2[^>]*>محصول آزمایشی/);
});

await test('ProductCard omits absent Brand and uses stable neutral media fallback', () => {
  const html = renderToStaticMarkup(createElement(ProductCard, { product: card() }));
  assert.match(html, /تصویر در دسترس نیست/);
  assert.doesNotMatch(html, /product-card__brand/);
  const invalid = renderToStaticMarkup(
    createElement(ProductCard, { product: card({ media: media({ derivatives: [] }) }) }),
  );
  assert.match(invalid, /تصویر در دسترس نیست/);
});
await test('ProductCard shows only valid comparison while preserving valid selling', () => {
  for (const [comparison, shouldShow] of [
    [money('15000'), true],
    [money('12350'), false],
    [money('10000'), false],
    [invalidMoney({ minor: 'oops', currency: 'IRR', unit: 'rial', scale: 0 }), false],
  ] as const) {
    const html = renderToStaticMarkup(
      createElement(ProductCard, { product: card({ offer: offer({ comparison }) }) }),
    );
    assert.match(html, /قیمت پایه/);
    assert.match(html, /۱٬۲۳۵/);
    assert.equal(/قیمت مقایسه‌ای/.test(html), shouldShow);
    assert.doesNotMatch(html, /تخفیف|٪|ریال|صرفه‌جویی/);
  }
});

await test('ProductCard keeps availability independent from missing or invalid selling', () => {
  for (const [product, availability] of [
    [card({ offer: offer({ selling: null, availability: 'available' }) }), 'موجود'],
    [card({ offer: offer({ selling: money('0'), availability: 'unavailable' }) }), 'ناموجود'],
    [card({ offer: offer({ selling: money('1234'), availability: 'unknown' }) }), 'موجودی نامشخص'],
    [card({ offer: null }), 'موجودی نامشخص'],
  ] as const) {
    const html = renderToStaticMarkup(createElement(ProductCard, { product }));
    assert.match(html, /قیمت در دسترس نیست/);
    assert.match(html, new RegExp(availability));
    assert.match(html, /href="\/product\/"/);
  }
});

await test('zero-stock Product stays discoverable with valid price and no purchase action', () => {
  const html = renderToStaticMarkup(
    createElement(ProductCard, {
      product: card({ offer: offer({ availability: 'unavailable' }) }),
    }),
  );
  assert.match(html, /ناموجود/);
  assert.match(html, /قیمت پایه/);
  assert.match(html, /href="\/product\/"/);
  assert.doesNotMatch(html, /<button|افزودن به سبد|خرید اکنون|علاقه|مقایسه|نمایش سریع/);
});
await test('ProductCard maps all approved availability states and neutral purchase restriction', () => {
  for (const [availability, expected] of [
    ['available', 'موجود'],
    ['unavailable', 'ناموجود'],
    ['unknown', 'موجودی نامشخص'],
  ] as const) {
    const html = renderToStaticMarkup(
      createElement(ProductCard, { product: card({ offer: offer({ availability }) }) }),
    );
    assert.match(html, new RegExp(expected));
  }
  const restricted = renderToStaticMarkup(
    createElement(ProductCard, {
      product: card({ offer: offer({ saleEligibilityStatus: 'pending_review' }) }),
    }),
  );
  assert.match(restricted, /خرید این محصول فعال نیست/);
  assert.doesNotMatch(restricted, /pending_review/);
});

await test('ProductCard renders no deferred badge, ranking or merchandising semantics', () => {
  const html = renderToStaticMarkup(createElement(ProductCard, { product: card() }));
  assert.doesNotMatch(
    html,
    /Bestseller|Popular|Featured|Recommended|New|پرفروش|محبوب|ویژه|پیشنهاد|جدید|کم مانده|فروش سریع/,
  );
  assert.doesNotMatch(html, /data-rank|data-position|badge/i);
});

await test('ProductCard rejects malformed essential identity instead of fabricating it', () => {
  for (const product of [
    card({ id: ' ' }),
    card({ title: ' ' }),
    card({ path: 'https://example.test/product/' }),
    card({ path: '//example.test/product/' }),
    card({ path: ' /product/' }),
  ]) {
    assert.throws(
      () => renderToStaticMarkup(createElement(ProductCard, { product })),
      /InvalidProductCardIdentity/,
    );
  }
});
