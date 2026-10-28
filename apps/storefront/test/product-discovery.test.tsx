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
  priceBasis: 'base_sellable',
  taxStatus: 'not_calculated',
  consumerPayable: null,
  purchasable: false,
  saleChannel: 'online_and_in_store',
  issues: [],
  selling: money('12350'),
  comparison: null,
  promotion: null,
  availability: 'available',
  evaluatedAt: '2026-09-17T00:00:00Z',
  ...overrides,
});
const darotime = (overrides: Partial<S['PromotionEffect']> = {}): S['PromotionEffect'] => ({
  promotionId: '11111111-1111-4111-8111-111111111111',
  campaignType: 'darotime',
  label: 'داروتایم',
  campaignName: 'کمپین آزمایشی',
  effectType: 'percentage',
  percentageBps: 2000,
  discountAmount: money('20000'),
  effectiveSelling: money('80000'),
  startsAt: '2026-09-17T00:00:00Z',
  endsAt: '2026-09-18T00:00:00Z',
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

await test('ProductCard accepts homepage-specific image sizes without affecting listing defaults', () => {
  const html = renderToStaticMarkup(
    createElement(ProductCard, {
      requestId: REQUEST_ID,
      product: card({ media: media() }),
      imageSizes: '(min-width: 40rem) 166px, calc(50vw - 36px)',
    }),
  );
  assert.equal(
    (html.match(/sizes="\(min-width: 40rem\) 166px, calc\(50vw - 36px\)"/g) ?? []).length,
    2,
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
      'sizes="(min-width: 90rem) 14rem, (min-width: 80rem) 16rem, (min-width: 64rem) 22vw, (min-width: 48rem) 27vw, (min-width: 21.75rem) calc(50vw - 2.75rem), calc(100vw - 3.625rem)"',
    ),
  );
  assert.equal((html.match(/sizes="/g) ?? []).length, 2);
  assert.match(html, /product\.jpg 480w/);
  assert.equal((html.match(/href="\/product\/"/g) ?? []).length, 1);
  assert.match(html, /product-card__quick-view-link/);
  assert.match(html, /aria-haspopup="dialog"/);
  assert.doesNotMatch(html, /product-card__quick-view-trigger/);
  assert.doesNotMatch(html, /<dialog\b/);
  assert.match(html, /aria-label="افزودن به علاقه‌مندی‌ها"/);
  assert.match(html, /aria-pressed="false"/);
  assert.match(html, /<h2[^>]*>محصول آزمایشی/);
});

await test('initial discovery row eagerly fetches cards without giving every image high priority', () => {
  const firstRow = renderToStaticMarkup(
    createElement(ProductCard, {
      requestId: REQUEST_ID,
      product: card(),
      eagerMedia: true,
    }),
  );
  assert.match(firstRow, /loading="eager"/);
  assert.match(firstRow, /fetchPriority="auto"/);
  assert.doesNotMatch(firstRow, /fetchPriority="high"/);

  const lowerRow = renderToStaticMarkup(
    createElement(ProductCard, { requestId: REQUEST_ID, product: card() }),
  );
  assert.match(lowerRow, /loading="lazy"/);
  assert.match(lowerRow, /fetchPriority="auto"/);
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
await test('ProductCard never exposes comparison price while preserving valid selling', () => {
  for (const comparison of [
    money('15000'),
    money('12350'),
    money('10000'),
    invalidMoney({ minor: 'oops', currency: 'IRR', unit: 'rial', scale: 0 }),
  ] as const) {
    const html = renderToStaticMarkup(
      createElement(ProductCard, {
        requestId: REQUEST_ID,
        product: card({ offer: offer({ comparison }) }),
      }),
    );
    assert.match(html, /۱٬۲۳۵/);
    assert.doesNotMatch(html, /قیمت پایه|قیمت داروتایم|قیمت مقایسه‌ای/);
    assert.doesNotMatch(html, /تخفیف|٪|ریال|صرفه‌جویی/);
  }
});

await test('DaroTime moves promotion UI onto the image and keeps mobile price hierarchy compact', () => {
  const html = renderToStaticMarkup(
    createElement(ProductCard, {
      requestId: REQUEST_ID,
      product: card({
        offer: offer({
          selling: money('100000'),
          comparison: money('120000'),
          promotion: darotime(),
          cartEligible: true,
        }),
      }),
    }),
  );

  assert.match(html, /data-darotime="true"/);
  assert.match(html, /product-card__promotion-overlay/);
  assert.match(html, /داروتایم/);
  assert.match(html, /۲۰٪/);
  assert.match(html, /۸٬۰۰۰/);
  assert.match(html, /<del[^>]*>.*۱۰٬۰۰۰.*تومان.*<\/del>/);
  assert.doesNotMatch(html, /قیمت مقایسه‌ای/);
  assert.doesNotMatch(html, /product-card__availability-overlay/);
  assert.doesNotMatch(html, /قیمت پایه|قیمت داروتایم/);
  assert.match(html, /افزودن به سبد/);
});

await test('fixed-amount DaroTime keeps the image badge without inventing a percentage', () => {
  const html = renderToStaticMarkup(
    createElement(ProductCard, {
      requestId: REQUEST_ID,
      product: card({
        offer: offer({
          selling: money('100000'),
          promotion: darotime({
            effectType: 'fixed_amount',
            percentageBps: null,
            discountAmount: money('15000'),
            effectiveSelling: money('85000'),
          }),
        }),
      }),
    }),
  );

  assert.match(html, /product-card__promotion-overlay/);
  assert.match(html, /داروتایم/);
  assert.match(html, /۸٬۵۰۰/);
  assert.doesNotMatch(html, /٪/);
});

await test('ProductCard keeps availability on media and never labels an available card as موجود', () => {
  const cases = [
    [card({ offer: offer({ selling: null, availability: 'available' }) }), 'available'],
    [card({ offer: offer({ selling: money('0'), availability: 'unavailable' }) }), 'unavailable'],
    [card({ offer: offer({ selling: money('1234'), availability: 'unknown' }) }), 'unknown'],
    [card({ offer: null }), 'unknown'],
  ] as const;

  for (const [product, state] of cases) {
    const html = renderToStaticMarkup(
      createElement(ProductCard, { requestId: REQUEST_ID, product }),
    );
    assert.match(html, /قیمت در دسترس نیست/);
    assert.match(html, /href="\/product\/"/);
    if (state === 'available') {
      assert.doesNotMatch(html, /product-card__availability-overlay/);
      assert.doesNotMatch(html, />موجود</);
    } else {
      assert.match(html, new RegExp('product-card__availability-overlay--' + state));
    }
  }
});

await test('cart-eligible Product exposes the compact purchase action without nesting it in the Product link', () => {
  const html = renderToStaticMarkup(
    createElement(ProductCard, {
      requestId: REQUEST_ID,
      product: card({ offer: offer({ cartEligible: true, availability: 'available' }) }),
    }),
  );
  assert.match(html, /cart-action--compact/);
  assert.match(html, /<button[^>]*>افزودن به سبد<\/button>/);
  assert.equal((html.match(/href="\/product\/"/g) ?? []).length, 1);
});

await test('in-store-only Product keeps price and availability but exposes no online purchase action', () => {
  const html = renderToStaticMarkup(
    createElement(ProductCard, {
      requestId: REQUEST_ID,
      product: card({
        offer: offer({
          saleChannel: 'in_store_only',
          cartEligible: false,
          cartIssues: ['product.in_store_only'],
          availability: 'available',
        }),
      }),
    }),
  );
  assert.match(html, /data-sale-channel="in_store_only"/);
  assert.match(html, /۱٬۲۳۵/);
  assert.match(html, /فقط خرید حضوری/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>فقط خرید حضوری<\/button>/);
  assert.doesNotMatch(html, /<button[^>]*>افزودن به سبد<\/button>/);
});

await test('zero-stock Product stays discoverable and moves ناموجود to the image treatment', () => {
  const html = renderToStaticMarkup(
    createElement(ProductCard, {
      requestId: REQUEST_ID,
      product: card({ offer: offer({ availability: 'unavailable' }) }),
    }),
  );
  assert.match(html, /product-card__availability-overlay--unavailable/);
  assert.match(html, /ناموجود/);
  assert.match(html, /۱٬۲۳۵/);
  assert.doesNotMatch(html, /قیمت پایه|قیمت داروتایم/);
  assert.match(html, /href="\/product\/"/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>ناموجود<\/button>/);
  assert.doesNotMatch(html, /افزودن به سبد|خرید اکنون|مقایسه|نمایش سریع/);
  assert.match(html, /افزودن به علاقه‌مندی‌ها/);
});
await test('ProductCard only surfaces unavailable or unknown inventory states on media', () => {
  for (const [availability, expectedClass] of [
    ['available', null],
    ['unavailable', 'product-card__availability-overlay--unavailable'],
    ['unknown', 'product-card__availability-overlay--unknown'],
  ] as const) {
    const html = renderToStaticMarkup(
      createElement(ProductCard, {
        requestId: REQUEST_ID,
        product: card({ offer: offer({ availability }) }),
      }),
    );
    if (expectedClass) assert.match(html, new RegExp(expectedClass));
    else assert.doesNotMatch(html, /product-card__availability-overlay/);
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
    assert.match(falseyComparison.html, /۱٬۲۳۵/);
    assert.doesNotMatch(falseyComparison.html, /قیمت پایه|قیمت داروتایم|قیمت مقایسه‌ای/);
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
