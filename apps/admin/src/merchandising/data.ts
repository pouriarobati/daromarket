import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { collectCursorPages } from '../catalog/reference-pages.js';

type S = components['schemas'];

export async function allBrands(): Promise<S['BrandAdmin'][]> {
  return collectCursorPages((cursor) =>
    api.call('admin.brand.list', {
      query: { limit: 100, ...(cursor ? { cursor } : {}) },
    }),
  );
}

export async function allCategories(
  kind: 'all' | 'root' | 'subcategory' = 'all',
): Promise<S['CategoryAdmin'][]> {
  return collectCursorPages((cursor) =>
    api.call('admin.category.list', {
      query: { limit: 100, kind, ...(cursor ? { cursor } : {}) },
    }),
  );
}

export async function allCollections(search = ''): Promise<S['ProductCollectionAdmin'][]> {
  return collectCursorPages((cursor) =>
    api.call('admin.collection.list', {
      query: { limit: 100, ...(search ? { q: search } : {}), ...(cursor ? { cursor } : {}) },
    }),
  );
}

export async function allBanners(search = ''): Promise<S['MerchandisingBannerListItem'][]> {
  return collectCursorPages((cursor) =>
    api.call('admin.banner.list', {
      query: { limit: 100, ...(search ? { q: search } : {}), ...(cursor ? { cursor } : {}) },
    }),
  );
}

export async function allBannerLists(search = ''): Promise<S['MerchandisingBannerListAdmin'][]> {
  return collectCursorPages((cursor) =>
    api.call('admin.bannerList.list', {
      query: { limit: 100, ...(search ? { q: search } : {}), ...(cursor ? { cursor } : {}) },
    }),
  );
}

export async function allLandings(search = ''): Promise<S['MerchandisingLandingListItem'][]> {
  return collectCursorPages((cursor) =>
    api.call('admin.landing.list', {
      query: { limit: 100, ...(search ? { q: search } : {}), ...(cursor ? { cursor } : {}) },
    }),
  );
}
