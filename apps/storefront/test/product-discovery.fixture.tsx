// Test-only Product Discovery DTOs; never imported by production routes.
import type { components } from '@daromarket/api-client';
type S = components['schemas'];
const evaluatedAt = '2026-09-17T00:00:00Z';
const money = (minor: string): S['Money'] => ({ minor, currency: 'IRR', unit: 'rial', scale: 0 });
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
  evaluatedAt,
  ...overrides,
});
const validPng =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zzj0AAAAASUVORK5CYII=';
const image = (name: string): S['MediaView'] => ({
  assetId: `asset-${name}`,
  manifestVersion: '1',
  alt: `تصویر ${name}`,
  derivatives: [
    {
      profile: 'card-png',
      url: name === 'broken' ? 'https://assets.example.test/broken.png' : validPng,
      width: 480,
      height: 480,
      mimeType: 'image/png',
    },
  ],
});
export const productDiscoveryCategory: S['CategoryPage'] = {
  category: { id: 'category', name: 'مکمل‌های آزمایشی' },
  breadcrumb: [],
  facets: [],
  evaluatedAt,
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
      media: image('comparison'),
      offer: offer({ comparison: money('15000') }),
    },
    {
      id: 'broken-media',
      title: 'محصول با شکست شبکه تصویر و مقصد سالم',
      path: '/broken/',
      brand: null,
      media: image('broken'),
      offer: offer({ saleEligibilityStatus: 'pending_review' }),
    },
  ],
};
