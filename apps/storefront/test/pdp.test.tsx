import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { components } from '@daromarket/api-client';
import { ProductContent } from '../src/CommerceDocument.js';
import { product as baseProduct } from './shell.fixture.js';

type S = components['schemas'];
type ProductPage = S['ProductPage'];

function render(data: ProductPage): string {
  return renderToStaticMarkup(createElement(ProductContent, { data }));
}

function withOffer(patch: Partial<S['OfferView']>): ProductPage {
  const sku = baseProduct.skus[0]!;
  return {
    ...baseProduct,
    skus: [{ ...sku, offer: { ...sku.offer, ...patch } }],
  };
}

await test('PDP renders exact Toman selling price, availability and purchase-disabled state', () => {
  const html = render(baseProduct);
  assert.match(html, /قیمت و موجودی/);
  assert.doesNotMatch(html, /قیمت پایه|قیمت مقایسه‌ای/);
  assert.match(html, /۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳/);
  assert.match(html, /تومان/);
  assert.doesNotMatch(html, /ریال/);
  assert.match(html, /ناموجود/);
  assert.doesNotMatch(html, /ارسال سفارش/);
  assert.doesNotMatch(html, /وقتی موجود شد به من اطلاع بده/);
  assert.match(html, /افزودن به سبد خرید/);
  assert.match(html, /<button[^>]*type="button"[^>]*disabled=""/);
  assert.match(html, /متن اصلی محصول/);
  assert.match(html, /تصویر محصول در دسترس نیست/);
  assert.equal((html.match(/<h1/g) ?? []).length, 1);
});

await test('PDP keeps availability visible when price is absent or invalid', () => {
  const absent = render(withOffer({ selling: null, availability: 'available' }));
  assert.match(absent, /قیمت در دسترس نیست/);
  assert.match(absent, /موجود/);

  const invalid = render(
    withOffer({
      selling: { minor: '0', currency: 'IRR', unit: 'rial', scale: 0 },
      availability: 'unknown',
    }),
  );
  assert.match(invalid, /قیمت در دسترس نیست/);
  assert.match(invalid, /موجودی نامشخص/);
  assert.doesNotMatch(invalid, />۰<.*تومان/s);
});

await test('PDP hides internal comparison prices regardless of their value', () => {
  const selling = { minor: '12350', currency: 'IRR', unit: 'rial', scale: 0 } as const;
  const valid = render(
    withOffer({
      selling,
      comparison: { minor: '20000', currency: 'IRR', unit: 'rial', scale: 0 },
    }),
  );
  assert.doesNotMatch(valid, /قیمت پایه|قیمت مقایسه‌ای/);
  assert.doesNotMatch(valid, /۲٬۰۰۰/);
  assert.doesNotMatch(valid, /تخفیف|درصد|صرفه/);

  const equal = render(withOffer({ selling, comparison: selling }));
  assert.doesNotMatch(equal, /قیمت مقایسه‌ای/);

  const invalidBase = render(
    withOffer({
      selling: { minor: '0', currency: 'IRR', unit: 'rial', scale: 0 },
      comparison: { minor: '20000', currency: 'IRR', unit: 'rial', scale: 0 },
    }),
  );
  assert.match(invalidBase, /قیمت در دسترس نیست/);
  assert.doesNotMatch(invalidBase, /قیمت مقایسه‌ای/);
});

const media: S['MediaView'] = {
  assetId: 'asset',
  manifestVersion: '1',
  alt: 'نمای محصول آزمایشی',
  derivatives: [
    {
      profile: 'card-webp-320',
      url: 'https://media.example.test/product-320.webp',
      width: 320,
      height: 320,
      mimeType: 'image/webp',
    },
    {
      profile: 'card-jpeg-640',
      url: 'https://media.example.test/product-640.jpg',
      width: 640,
      height: 640,
      mimeType: 'image/jpeg',
    },
  ],
};

await test('PDP renders safe ready media and falls back for a malformed manifest', () => {
  const ready = render({ ...baseProduct, media: [media] });
  assert.match(ready, /<picture class="pdp__picture">/);
  assert.match(ready, /نمای محصول آزمایشی/);
  assert.match(ready, /fetchPriority="high"/);
  assert.match(ready, /product-320\.webp 320w/);

  const malformed: S['MediaView'] = {
    ...media,
    derivatives: [{ ...media.derivatives[0]!, url: '/relative.webp' }],
  };
  const fallback = render({ ...baseProduct, media: [malformed] });
  assert.match(fallback, /تصویر محصول در دسترس نیست/);
  assert.doesNotMatch(fallback, /relative\.webp/);

  const credentialed: S['MediaView'] = {
    ...media,
    derivatives: [
      { ...media.derivatives[0]!, url: 'https://user:secret@media.example.test/private.webp' },
    ],
  };
  const credentialFallback = render({ ...baseProduct, media: [credentialed] });
  assert.match(credentialFallback, /تصویر محصول در دسترس نیست/);
  assert.doesNotMatch(credentialFallback, /user:secret/);
});

await test('PDP preserves optional Brand and governed existing body semantics', () => {
  const html = render({
    ...baseProduct,
    product: {
      ...baseProduct.product,
      brand: { id: 'brand', name: 'برند آزمایشی', path: '/brand/test/' },
      body: {
        schemaVersion: 1,
        blocks: [
          { id: 'h3', type: 'heading', level: 3, text: 'جزئیات بیشتر' },
          { id: 'list', type: 'list', items: ['مورد اول', 'مورد دوم'] },
        ],
      },
    },
  });
  assert.match(html, /برند: <a href="\/brand\/test\/">برند آزمایشی<\/a>/);
  assert.match(html, /<h3>جزئیات بیشتر<\/h3>/);
  assert.match(html, /<li>مورد اول<\/li>/);
  assert.doesNotMatch(html, /داروساز|تایید پزشکی|گواهی/);
});

await test('PDP renders only public review data, derived summary and verified-purchase evidence', () => {
  const html = render({
    ...baseProduct,
    reviews: {
      summary: {
        reviewCount: 2,
        averageRating: 4.5,
        oneStar: 0,
        twoStar: 0,
        threeStar: 0,
        fourStar: 1,
        fiveStar: 1,
      },
      items: [
        {
          id: 'review-1',
          reviewerDisplayName: 'خریدار آزمایشی',
          rating: 5,
          verifiedPurchase: true,
          text: 'از محصول راضی بودم.',
          createdAt: '2026-10-01T10:00:00Z',
          replies: [
            {
              id: 'reply-1',
              authorDisplayName: 'پشتیبانی دارومارکت',
              text: 'از ثبت تجربه شما ممنونیم.',
              createdAt: '2026-10-02T10:00:00Z',
            },
          ],
        },
      ],
      pageInfo: { page: 1, pageSize: 5, total: 2, pageCount: 1 },
    },
  });
  assert.match(html, /امتیازها و نظرات/);
  assert.match(html, /۴٫۵/);
  assert.match(html, /۲ نظر/);
  assert.match(html, /خریدار آزمایشی/);
  assert.match(html, /خرید تأییدشده/);
  assert.match(html, /از محصول راضی بودم/);
  assert.match(html, /پشتیبانی دارومارکت/);
  assert.match(html, /از ثبت تجربه شما ممنونیم/);
  assert.doesNotMatch(html, /sourceReviewId|sourceProductId|customerId|moderatedBy/);
});

await test('PDP has an explicit empty reviews state without fabricated aggregate rating', () => {
  const html = render(baseProduct);
  assert.match(html, /هنوز نظری برای این محصول ثبت نشده است/);
  assert.doesNotMatch(html, /میانگین .* از ۵/);
});

await test('PDP renders provenance-backed related products without popularity claims', () => {
  const related: ProductPage = {
    ...baseProduct,
    recommendations: {
      strategyVersion: 'related-v1',
      basis: 'category_and_brand',
      items: [
        {
          id: 'related-product',
          title: 'محصول مرتبط آزمایشی',
          path: '/related-product/',
          media: null,
          brand: { id: 'brand', name: 'برند مرتبط' },
          offer: baseProduct.skus[0]!.offer,
        },
      ],
    },
  };

  const html = render(related);
  assert.match(html, /محصولات مرتبط/);
  assert.match(html, /data-recommendation-strategy="related-v1"/);
  assert.match(html, /data-recommendation-basis="category_and_brand"/);
  assert.match(html, /محصول مرتبط آزمایشی/);
  assert.match(html, /href="\/related-product\/"/);
  assert.doesNotMatch(html, /پرفروش|محبوب‌ترین|خریداران دیگر/);
});

await test('PDP renders SKU-less active products safely without fake price or cart action', () => {
  const html = render({ ...baseProduct, skus: [] });
  assert.match(html, /<h1[^>]*>.*<\/h1>/s);
  assert.match(html, /ناموجود/);
  assert.match(html, /قیمت در دسترس نیست/);
  assert.match(html, /این محصول در حال حاضر موجود نیست/);
  assert.doesNotMatch(html, /افزودن به سبد خرید|افزودن به سبد/);
  assert.doesNotMatch(html, /pdp-mobile-purchase/);
});

await test('PDP rejects malformed essential identity and unsupported multiple-SKU shape', () => {
  assert.throws(
    () =>
      render({
        ...baseProduct,
        product: { ...baseProduct.product, title: '   ' },
      }),
    /InvalidProductPageIdentity/,
  );
  assert.throws(
    () => render({ ...baseProduct, skus: [baseProduct.skus[0]!, baseProduct.skus[0]!] }),
    /InvalidProductPageSkuShape/,
  );
});

await test('PDP renders in-store-only commerce with pharmacy details and no online cart action', () => {
  const selling = { minor: '12350', currency: 'IRR', unit: 'rial', scale: 0 } as const;
  const html = render(
    withOffer({
      selling,
      availability: 'available',
      saleChannel: 'in_store_only',
      cartEligible: false,
      cartIssues: ['product.in_store_only'],
    }),
  );
  assert.match(html, /موجود در داروخانه/);
  assert.match(html, /فقط خرید حضوری/);
  assert.doesNotMatch(html, /ارسال سفارش/);
  assert.match(html, /داروخانه دکتر صومعه/);
  assert.match(html, /05143344359/);
  assert.match(html, /مسیریابی/);
  assert.match(html, /aria-label="خرید حضوری"/);
  assert.doesNotMatch(html, /افزودن به سبد خرید/);
});

await test('PDP uses the server cart eligibility decision', () => {
  const selling = { minor: '12350', currency: 'IRR', unit: 'rial', scale: 0 } as const;
  const denied = render(
    withOffer({
      selling,
      availability: 'available',
      cartEligible: false,
    }),
  );
  assert.match(denied, /<button[^>]*type="button"[^>]*disabled=""/);
  assert.doesNotMatch(denied, /pdp-mobile-purchase/);
  const allowed = render(
    withOffer({
      selling,
      availability: 'available',
      cartEligible: true,
    }),
  );
  assert.doesNotMatch(allowed, /<button[^>]*type="button"[^>]*disabled=""/);
  assert.match(allowed, /pdp-mobile-purchase/);
  assert.match(allowed, /aria-label="خرید سریع"/);
  assert.match(allowed, /ارسال سفارش/);
  assert.match(allowed, /افزودن به سبد/);
});

await test('PDP decodes imported character references and structures legacy feature bullets', () => {
  const html = render({
    ...baseProduct,
    product: {
      ...baseProduct.product,
      shortDescription:
        '&#8211; کاهش لکه&#8217;های پوست &#8211; مناسب پوست خشک &#8211; حاوی ویتامین',
      body: {
        schemaVersion: 1,
        blocks: [
          {
            id: 'desc',
            type: 'paragraph',
            text: 'توضیح &amp; کاربرد &lt;script&gt;test&lt;/script&gt;',
          },
        ],
      },
    },
  });
  assert.match(html, /class="pdp__summary-list"/);
  assert.match(html, /<li>کاهش لکه’های پوست<\/li>/);
  assert.match(html, /<li>مناسب پوست خشک<\/li>/);
  assert.match(html, /<li>حاوی ویتامین<\/li>/);
  assert.doesNotMatch(html, /&amp;#8211;|&amp;#8217;|&#8211;|&#8217;/);
  assert.match(html, /توضیح &amp; کاربرد &lt;script&gt;test&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>test<\/script>/);
});

await test('PDP decodes double-encoded imported text without rendering untrusted markup', () => {
  const html = render({
    ...baseProduct,
    product: {
      ...baseProduct.product,
      shortDescription: '&amp;#8211; نکته اول &amp;#8211; نکته دوم',
    },
  });
  assert.match(html, /<li>نکته اول<\/li>/);
  assert.match(html, /<li>نکته دوم<\/li>/);
  assert.doesNotMatch(html, /&amp;#8211;/);
});

await test('PDP displays only validated Darotime discounts consistently on mobile and desktop', () => {
  const money = (minor: string) => ({
    minor,
    currency: 'IRR' as const,
    unit: 'rial' as const,
    scale: 0 as const,
  });
  const promo: S['PromotionEffect'] = {
    promotionId: 'promo',
    campaignType: 'darotime',
    label: 'داروتایم',
    campaignName: 'promotion',
    effectType: 'percentage',
    percentageBps: 2000,
    discountAmount: money('1600000'),
    effectiveSelling: money('6400000'),
    startsAt: '2026-10-01T00:00:00Z',
    endsAt: '2026-11-01T00:00:00Z',
  };
  const good = render(
    withOffer({
      selling: money('8000000'),
      comparison: money('10000000'),
      promotion: promo,
      availability: 'available',
      cartEligible: true,
    }),
  );
  assert.match(good, /<del><bdi>۸۰۰٬۰۰۰<\/bdi> تومان<\/del>/);
  assert.match(good, /<bdi>۶۴۰٬۰۰۰<\/bdi>/);
  assert.doesNotMatch(good, /قیمت پایه|قیمت مقایسه‌ای|۱٬۰۰۰٬۰۰۰/);
  const invalid = render(
    withOffer({
      selling: money('8000000'),
      promotion: { ...promo, effectiveSelling: money('9000000') },
      availability: 'available',
      cartEligible: true,
    }),
  );
  assert.doesNotMatch(invalid, /pdp__promotion-badge|۹۰۰٬۰۰۰/);
  assert.match(invalid, /<bdi>۸۰۰٬۰۰۰<\/bdi>/);
});
