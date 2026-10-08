// Test-only DTOs; never imported by production routes or API handlers.
import type { components } from '@daromarket/api-client';
type S = components['schemas'];
const evaluatedAt = '2026-09-16T00:00:00Z';
export const navigation: S['NavigationView'] = {
  categories: [{ id: 'category', name: 'دستهٔ آزمایشی', path: '/category/', parentId: null }],
  brands: [{ id: 'brand', name: 'برند آزمایشی', path: '/brand/' }],
  links: [],
  evaluatedAt,
};
const offer: S['OfferView'] = {
  skuId: 'sku',
  priceBasis: 'base_sellable',
  taxStatus: 'not_calculated',
  consumerPayable: null,
  purchasable: false,
  saleChannel: 'online_and_in_store',
  issues: [],
  selling: { minor: '90071992547409930', currency: 'IRR', unit: 'rial', scale: 0 },
  comparison: null,
  promotion: null,
  availability: 'unavailable',
  evaluatedAt,
};
export const product: S['ProductPage'] = {
  product: {
    id: 'product',
    title: 'محصول آزمایشی با نام بلند و متن فارسی برای بررسی خوانایی',
    shortDescription: 'توضیح آزمایشی',
    brand: null,
    attributes: [],
    quickView: { tags: [], facts: [], benefits: [], labels: [] },
    body: { schemaVersion: 1, blocks: [{ id: 'body', type: 'paragraph', text: 'متن اصلی محصول' }] },
  },
  options: [],
  skus: [{ id: 'sku', options: [], offer }],
  media: [],
  breadcrumb: [{ label: navigation.categories[0]!.name, path: '/category/' }],
  reviews: {
    summary: {
      reviewCount: 0,
      averageRating: 0,
      oneStar: 0,
      twoStar: 0,
      threeStar: 0,
      fourStar: 0,
      fiveStar: 0,
    },
    items: [],
    pageInfo: { page: 1, pageSize: 5, total: 0, pageCount: 0 },
  },
  seo: {
    routeId: 'product-route',
    path: '/product/',
    canonicalPath: '/product/',
    title: 'محصول آزمایشی',
    description: 'توضیح آزمایشی',
    indexable: true,
  },
  structuredData: [
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'محصول آزمایشی',
      description: '<test>\u2028\u2029',
    },
  ],
  evaluatedAt,
};
export const category: S['CategoryPage'] = {
  category: { id: 'category', name: navigation.categories[0]!.name },
  breadcrumb: [],
  facets: [],
  brandFacet: {
    values: [{ brandId: navigation.brands[0]!.id, name: navigation.brands[0]!.name, count: 2 }],
  },
  priceFacet: { minIrr: '900000', maxIrr: '1200000' },
  availabilityFacet: { inStockCount: 1 },
  evaluatedAt,
  rankingVersion: null,
  pageInfo: { page: 1, pageSize: 24, total: 2, pageCount: 2 },
  seo: {
    routeId: 'category-route',
    path: '/category/',
    canonicalPath: '/category/',
    title: 'دستهٔ آزمایشی',
    description: '',
    indexable: true,
  },
  items: [
    {
      id: 'product',
      title: product.product.title,
      path: '/product/',
      brand: null,
      media: null,
      offer,
    },
  ],
};

export const brand: S['BrandPage'] = {
  brand: { id: 'brand', name: navigation.brands[0]!.name },
  facets: [],
  priceFacet: category.priceFacet,
  availabilityFacet: category.availabilityFacet,
  evaluatedAt,
  pageInfo: { page: 1, pageSize: 24, total: 2, pageCount: 2 },
  seo: {
    routeId: 'brand-route',
    path: '/brand/',
    canonicalPath: '/brand/',
    title: 'برند آزمایشی',
    description: '',
    indexable: true,
  },
  items: category.items,
};
