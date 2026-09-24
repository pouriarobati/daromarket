import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { components } from '@daromarket/api-client';
import { CategoryContent } from '../src/CommerceDocument.js';
import { ProductCard } from '../src/product-discovery/ProductCard.js';
import { formatTomanMoney, formatSellableToman } from '../src/product-discovery/money.js';
import { productDiscoveryCategory } from './product-discovery.fixture.js';

type S = components['schemas'];
const REQUEST_ID = 'req-product-discovery-test';
const money = (minor: string): S['Money'] => ({ minor, currency: 'IRR', unit: 'rial', scale: 0 });
const invalidMoney = (value: object): S['Money'] => value as S['Money'];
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
const card = (overrides: Partial<S['ProductCard']> = {}): S['ProductCard'] => ({
  id: 'product',
  title: 'محصول آزمایشی ZWNJ‌دار با نام کامل',
  path: '/product/',
  media: media(),
  brand: null,
  offer: offer(),
  ...overrides,
});
const captureWarnings = (render: () => string) => {
  const warnings: string[] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => warnings.push(args.map(String).join(' '));
  try {
    return { html: render(), warnings };
  } finally {
    console.warn = original;
  }
};
const warningCodes = (warnings: string[]) =>
  warnings.map((line) => (JSON.parse(line) as { code: string }).code);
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
  promotion: null,
  availability: 'available',
  evaluatedAt: '2026-09-17T00:00:00Z',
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
  assert.throws(() => formatTomanMoney(null as unknown as S['Money']), /InvalidMoneyTuple/);
  assert.throws(() => formatTomanMoney(false as unknown as S['Money']), /InvalidMoneyTuple/);
  assert.throws(() => formatSellableToman(money('0')));
  assert.throws(() => formatSellableToman(money('1234')));
  assert.throws(() =>
    formatTomanMoney(invalidMoney({ minor: '-10', currency: 'IRR', unit: 'rial', scale: 0 })),
  );
  assert.throws(() =>
    formatTomanMoney(invalidMoney({ minor: '100', currency: 'USD', unit: 'rial', scale: 0 })),
  );
  assert.throws(
    () =>
      formatTomanMoney(
        invalidMoney({
          minor: 144115188075855990,
          currency: 'IRR',
          unit: 'rial',
          scale: 0,
        }),
      ),
    /InvalidMoneyTuple/,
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
  assert.throws(
    () =>
      formatTomanMoney(
        invalidMoney({
          minor: '9'.repeat(10000),
          currency: 'IRR',
          unit: 'rial',
          scale: 0,
        }),
      ),
    /InvalidMoneyTuple/,
  );
});

await test('ProductCard renders optional Brand and ready media with one canonical destination', () => {
  const html = renderToStaticMarkup(
    createElement(ProductCard, {
      requestId: REQUEST_ID,
      product: card({ brand: { id: 'brand', name: 'Brand آزمایشی' }, media: media() }),
      primary: true,
    }),
  );
  assert.match(html, /Brand آزمایشی/);
  assert.match(html, /<picture/);
  assert.match(html, /loading="eager"/);
  assert.match(html, /fetchPriority="high"/);
  assert.match(html, /alt=""/);
  assert.ok(
    html.includes(
      'sizes="(min-width: 80rem) 12.5rem, (min-width: 64rem) 25vw, (min-width: 48rem) 33.333vw, (min-width: 21rem) calc(50vw - 3rem - 2px), calc(100vw - 3.5rem - 2px)"',
    ),
  );
  assert.equal((html.match(/sizes="/g) ?? []).length, 2);
  assert.match(html, /product\.jpg 480w/);
  assert.equal((html.match(/href="\/product\/"/g) ?? []).length, 1);
  assert.match(html, /<h2[^>]*>محصول آزمایشی/);
});

await test('ProductCard omits absent Brand and uses stable neutral media fallback', () => {
  const missing = captureWarnings(() =>
    renderToStaticMarkup(
      createElement(ProductCard, { requestId: REQUEST_ID, product: card({ media: null }) }),
    ),
  );
  assert.match(missing.html, /product-card__image-placeholder/);
  assert.doesNotMatch(missing.html, /product-card__brand/);
  assert.deepEqual(warningCodes(missing.warnings), ['missing-media']);

  const invalid = captureWarnings(() =>
    renderToStaticMarkup(
      createElement(ProductCard, {
        requestId: REQUEST_ID,
        product: card({ media: media({ derivatives: [] }) }),
      }),
    ),
  );
  assert.match(invalid.html, /product-card__image-placeholder/);
  assert.deepEqual(warningCodes(invalid.warnings), ['invalid-media']);

  for (const malformed of [
    { ...media(), derivatives: undefined },
    { ...media(), derivatives: [null] },
    {
      ...media(),
      derivatives: [{ ...media().derivatives[0]!, width: 320.5 }],
    },
    {
      ...media(),
      derivatives: [{ ...media().derivatives[0]!, height: 320.5 }],
    },
    {
      ...media(),
      derivatives: [{ ...media().derivatives[0]!, width: 10_001 }],
    },
    {
      ...media(),
      derivatives: [{ ...media().derivatives[0]!, height: 1e21 }],
    },
    {
      ...media(),
      derivatives: [{ ...media().derivatives[0]!, url: '   ' }],
    },
    {
      ...media(),
      derivatives: [{ ...media().derivatives[0]!, url: 'not-a-url' }],
    },
    {
      ...media(),
      derivatives: [{ ...media().derivatives[0]!, url: 'javascript:alert(1)' }],
    },
    {
      ...media(),
      derivatives: [
        {
          ...media().derivatives[0]!,
          url: 'https://cdn.example/a.png 1x, https://other.example/b.png',
        },
      ],
    },
    {
      ...media(),
      derivatives: [...media().derivatives, { ...media().derivatives[0]!, width: 0 }],
    },
    false,
  ]) {
    const result = captureWarnings(() =>
      renderToStaticMarkup(
        createElement(ProductCard, {
          requestId: REQUEST_ID,
          product: card({ media: malformed as unknown as S['MediaView'] }),
        }),
      ),
    );
    assert.match(result.html, /product-card__image-placeholder/);
    assert.deepEqual(warningCodes(result.warnings), ['invalid-media']);
  }
});
await test('ProductCard shows only valid comparison while preserving valid selling', () => {
  for (const [comparison, shouldShow] of [
    [money('15000'), true],
    [money('12350'), false],
    [money('10000'), false],
    [invalidMoney({ minor: 'oops', currency: 'IRR', unit: 'rial', scale: 0 }), false],
  ] as const) {
    const html = renderToStaticMarkup(
      createElement(ProductCard, {
        requestId: REQUEST_ID,
        product: card({ offer: offer({ comparison }) }),
      }),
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
    const html = renderToStaticMarkup(
      createElement(ProductCard, { requestId: REQUEST_ID, product }),
    );
    assert.match(html, /قیمت در دسترس نیست/);
    assert.match(html, new RegExp(availability));
    assert.match(html, /href="\/product\/"/);
  }
});

await test('zero-stock Product stays discoverable with valid price and no purchase action', () => {
  const html = renderToStaticMarkup(
    createElement(ProductCard, {
      requestId: REQUEST_ID,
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
      createElement(ProductCard, {
        requestId: REQUEST_ID,
        product: card({ offer: offer({ availability }) }),
      }),
    );
    assert.match(html, new RegExp(expected));
  }
  const restricted = renderToStaticMarkup(
    createElement(ProductCard, {
      requestId: REQUEST_ID,
      product: card({ offer: offer({ saleEligibilityStatus: 'pending_review' }) }),
    }),
  );
  assert.match(restricted, /خرید این محصول فعال نیست/);
  assert.doesNotMatch(restricted, /pending_review/);

  for (const saleEligibilityStatus of ['unexpected', undefined] as const) {
    const malformed = captureWarnings(() =>
      renderToStaticMarkup(
        createElement(ProductCard, {
          requestId: REQUEST_ID,
          product: card({
            offer: {
              ...offer(),
              saleEligibilityStatus,
            } as unknown as S['OfferView'],
          }),
        }),
      ),
    );
    assert.match(malformed.html, /خرید این محصول فعال نیست/);
    assert.deepEqual(warningCodes(malformed.warnings), ['invalid-sale-eligibility']);
  }
});

await test('ProductCard reports only safe structured contract diagnostics', () => {
  const malformedOffer = {
    ...offer(),
    selling: invalidMoney({ minor: 'SECRET-MONEY', currency: 'IRR', unit: 'rial', scale: 0 }),
    availability: 'broken-state',
  } as unknown as S['OfferView'];
  const result = captureWarnings(() =>
    renderToStaticMarkup(
      createElement(ProductCard, {
        requestId: REQUEST_ID,
        product: card({
          id: 'product-safe',
          title: 'Sensitive Product Title',
          path: '/sensitive-path/',
          brand: { id: '', name: '' },
          media: null,
          offer: malformedOffer,
        }),
      }),
    ),
  );
  const parsed = result.warnings.map((line) => JSON.parse(line) as Record<string, unknown>);
  assert.deepEqual(
    parsed.map((entry) => entry.code).sort(),
    ['invalid-availability', 'invalid-brand', 'invalid-selling-money', 'missing-media'].sort(),
  );
  for (const entry of parsed) {
    assert.equal(entry.event, 'ProductDiscoveryContractViolation');
    assert.equal(entry.category, 'product-discovery-contract');
    assert.equal(entry.requestId, REQUEST_ID);
    assert.equal(entry.productId, 'product-safe');
  }
  assert.doesNotMatch(
    result.warnings.join(' '),
    /SECRET-MONEY|Sensitive Product Title|sensitive-path/,
  );

  const lower = captureWarnings(() =>
    renderToStaticMarkup(
      createElement(ProductCard, {
        requestId: REQUEST_ID,
        product: card({ offer: offer({ comparison: money('10000') }) }),
      }),
    ),
  );
  assert.deepEqual(warningCodes(lower.warnings), ['comparison-below-selling']);

  const invalidComparison = captureWarnings(() =>
    renderToStaticMarkup(
      createElement(ProductCard, {
        requestId: REQUEST_ID,
        product: card({
          offer: offer({
            comparison: invalidMoney({ minor: 'oops', currency: 'IRR', unit: 'rial', scale: 0 }),
          }),
        }),
      }),
    ),
  );
  assert.deepEqual(warningCodes(invalidComparison.warnings), ['invalid-comparison-money']);

  const numericSelling = captureWarnings(() =>
    renderToStaticMarkup(
      createElement(ProductCard, {
        requestId: REQUEST_ID,
        product: card({
          offer: offer({
            selling: invalidMoney({
              minor: 144115188075855990,
              currency: 'IRR',
              unit: 'rial',
              scale: 0,
            }),
          }),
        }),
      }),
    ),
  );
  assert.match(numericSelling.html, /قیمت در دسترس نیست/);
  assert.deepEqual(warningCodes(numericSelling.warnings), ['invalid-selling-money']);

  for (const selling of [0, false, ''] as const) {
    const falseySelling = captureWarnings(() =>
      renderToStaticMarkup(
        createElement(ProductCard, {
          requestId: REQUEST_ID,
          product: card({
            offer: offer({ selling: selling as unknown as S['Money'] }),
          }),
        }),
      ),
    );
    assert.match(falseySelling.html, /قیمت در دسترس نیست/);
    assert.deepEqual(warningCodes(falseySelling.warnings), ['invalid-selling-money']);
  }

  for (const comparison of [0, false, ''] as const) {
    const falseyComparison = captureWarnings(() =>
      renderToStaticMarkup(
        createElement(ProductCard, {
          requestId: REQUEST_ID,
          product: card({
            offer: offer({ comparison: comparison as unknown as S['Money'] }),
          }),
        }),
      ),
    );
    assert.match(falseyComparison.html, /قیمت پایه/);
    assert.doesNotMatch(falseyComparison.html, /قیمت مقایسه‌ای/);
    assert.deepEqual(warningCodes(falseyComparison.warnings), ['invalid-comparison-money']);
  }

  const invalidOffer = captureWarnings(() =>
    renderToStaticMarkup(
      createElement(ProductCard, {
        requestId: REQUEST_ID,
        product: card({ offer: false as unknown as S['OfferView'] }),
      }),
    ),
  );
  assert.match(invalidOffer.html, /قیمت در دسترس نیست/);
  assert.match(invalidOffer.html, /موجودی نامشخص/);
  assert.deepEqual(warningCodes(invalidOffer.warnings), ['invalid-offer-price-contract']);

  const invalidBrand = captureWarnings(() =>
    renderToStaticMarkup(
      createElement(ProductCard, {
        requestId: REQUEST_ID,
        product: card({ brand: false as unknown as S['ProductCard']['brand'] }),
      }),
    ),
  );
  assert.doesNotMatch(invalidBrand.html, /product-card__brand/);
  assert.deepEqual(warningCodes(invalidBrand.warnings), ['invalid-brand']);

  const inconsistent = captureWarnings(() =>
    renderToStaticMarkup(
      createElement(ProductCard, {
        requestId: REQUEST_ID,
        product: card({
          offer: { ...offer(), purchasable: true } as unknown as S['OfferView'],
        }),
      }),
    ),
  );
  assert.deepEqual(warningCodes(inconsistent.warnings), ['invalid-offer-price-contract']);

  const unexpectedTax = captureWarnings(() =>
    renderToStaticMarkup(
      createElement(ProductCard, {
        requestId: REQUEST_ID,
        product: card({
          offer: { ...offer(), taxStatus: 'calculated' } as unknown as S['OfferView'],
        }),
      }),
    ),
  );
  assert.deepEqual(warningCodes(unexpectedTax.warnings), ['invalid-offer-price-contract']);
});

await test('ProductCard renders no deferred badge, ranking or merchandising semantics', () => {
  const html = renderToStaticMarkup(
    createElement(ProductCard, { requestId: REQUEST_ID, product: card() }),
  );
  assert.doesNotMatch(
    html,
    /Bestseller|Popular|Featured|Recommended|New|پرفروش|محبوب|ویژه|پیشنهاد|جدید|کم مانده|فروش سریع/,
  );
  assert.doesNotMatch(html, /data-rank|data-position|badge/i);
});

await test('CategoryContent lets ProductCard diagnose malformed list items before key access', () => {
  const data = {
    ...productDiscoveryCategory,
    items: [null as unknown as S['ProductCard']],
  };
  const result = captureWarnings(() => {
    assert.throws(
      () => renderToStaticMarkup(createElement(CategoryContent, { data, requestId: REQUEST_ID })),
      /InvalidProductCardIdentity/,
    );
    return '';
  });
  assert.deepEqual(warningCodes(result.warnings), ['invalid-identity']);
  const diagnostic = JSON.parse(result.warnings[0]!) as { requestId: string };
  assert.equal(diagnostic.requestId, REQUEST_ID);
});

await test('ProductCard rejects malformed essential identity instead of fabricating it', () => {
  for (const product of [
    null as unknown as S['ProductCard'],
    false as unknown as S['ProductCard'],
    card({ id: ' ' }),
    card({ title: ' ' }),
    card({ path: 'https://example.test/product/' }),
    card({ path: '//example.test/product/' }),
    card({ path: '/\\evil.example/product' }),
    card({ path: '/product/\u0000' }),
    card({ path: ' /product/' }),
  ]) {
    const result = captureWarnings(() => {
      assert.throws(
        () => renderToStaticMarkup(createElement(ProductCard, { requestId: REQUEST_ID, product })),
        /InvalidProductCardIdentity/,
      );
      return '';
    });
    assert.deepEqual(warningCodes(result.warnings), ['invalid-identity']);
    const diagnostic = JSON.parse(result.warnings[0]!) as { requestId: string };
    assert.equal(diagnostic.requestId, REQUEST_ID);
  }
});
