// Test-only Product Discovery DTOs; never imported by production routes.
import type { components } from '@daromarket/api-client';
type S = components['schemas'];
const evaluatedAt = '2026-09-17T00:00:00Z';
const money = (minor: string): S['Money'] => ({ minor, currency: 'IRR', unit: 'rial', scale: 0 });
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
  evaluatedAt,
  ...overrides,
});
type Derivative = S['MediaView']['derivatives'][number];
const webpDerivative = (name: string, width: number): Derivative => ({
  profile: `card-webp-${width}`,
  url: `https://assets.example.test/${name}-${width}.webp`,
  width,
  height: width,
  mimeType: 'image/webp',
});
const pngDerivative = (name: string, width: number): Derivative => ({
  profile: `card-png-${width}`,
  url: `https://assets.example.test/${name}-${width}.png`,
  width,
  height: width,
  mimeType: 'image/png',
});
const image = (name: string, webp = true): S['MediaView'] => ({
  assetId: `asset-${name}`,
  manifestVersion: '1',
  alt: 'fixture media',
  derivatives: [
    ...(webp ? [320, 640, 960, 1280].map((width) => webpDerivative(name, width)) : []),
    ...[320, 640, 960, 1280].map((width) => pngDerivative(name, width)),
  ],
});
export const productDiscoveryCategory: S['CategoryPage'] = {
  category: { id: 'category', name: 'مکمل‌های آزمایشی' },
  breadcrumb: [],
  facets: [],
  brandFacet: {
    values: [
      { brandId: 'brand', name: 'Example Brand', count: 1 },
      { brandId: 'brand-2', name: 'برند دوم', count: 1 },
    ],
  },
  priceFacet: { minIrr: '12350', maxIrr: '9999990' },
  availabilityFacet: { inStockCount: 3 },
  evaluatedAt,
  rankingVersion: null,
  pageInfo: { page: 1, pageSize: 24, total: 5, pageCount: 2 },
  seo: {
    routeId: 'category-route',
    path: '/category/',
    canonicalPath: '/category/',
    title: 'مکمل‌های آزمایشی',
    description: '',
    indexable: true,
  },
  items: [
    {
      id: 'available',
      title: 'محصول موجود با Brand لاتین Example و عنوان کامل فارسی',
      path: '/available/',
      brand: { id: 'brand', name: 'Example Brand' },
      media: image('available'),
      offer: offer(),
    },
    {
      id: 'unavailable',
      title: 'محصول ناموجود با قیمت معتبر که باید همچنان قابل کشف بماند',
      path: '/unavailable/',
      brand: null,
      media: null,
      offer: offer({ availability: 'unavailable' }),
    },
    {
      id: 'unknown',
      title: 'محصول با موجودی نامشخص و قیمت در دسترس نیست',
      path: '/unknown/',
      brand: null,
      media: null,
      offer: offer({ selling: null, availability: 'unknown' }),
    },
    {
      id: 'comparison',
      title:
        'محصول مقایسه‌ای با عنوان بسیار طولانی برای بررسی شکستن سطر، نیم‌فاصله‌دار و Latin Model X200 بدون حذف محتوا',
      path: '/comparison/',
      brand: { id: 'brand-2', name: 'برند دوم' },
      media: image('comparison', false),
      offer: offer({ comparison: money('15000') }),
    },
    {
      id: 'broken-media',
      title: 'محصول با شکست شبکه تصویر و مقصد سالم',
      path: '/broken/',
      brand: null,
      media: image('broken'),
      offer: offer({
        selling: money('99999999999999999999999999999999999990'),
      }),
    },
  ],
};
