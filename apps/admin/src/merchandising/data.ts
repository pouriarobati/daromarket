import type { components } from '@daromarket/api-client';
import { api } from '../api.js';

type S = components['schemas'];

export async function allBrands(): Promise<S['BrandAdmin'][]> {
  const values: S['BrandAdmin'][] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page += 1) {
    const result = await api.call('admin.brand.list', {
      query: { limit: 100, ...(cursor ? { cursor } : {}) },
    });
    values.push(...result.items);
    cursor = result.pageInfo.nextCursor ?? undefined;
    if (!cursor) break;
  }
  return values;
}

export async function allCategories(
  kind: 'all' | 'root' | 'subcategory' = 'all',
): Promise<S['CategoryAdmin'][]> {
  const values: S['CategoryAdmin'][] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page += 1) {
    const result = await api.call('admin.category.list', {
      query: { limit: 100, kind, ...(cursor ? { cursor } : {}) },
    });
    values.push(...result.items);
    cursor = result.pageInfo.nextCursor ?? undefined;
    if (!cursor) break;
  }
  return values;
}

export async function allCollections(search = ''): Promise<S['ProductCollectionAdmin'][]> {
  const values: S['ProductCollectionAdmin'][] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page += 1) {
    const result = await api.call('admin.collection.list', {
      query: { limit: 100, ...(search ? { q: search } : {}), ...(cursor ? { cursor } : {}) },
    });
    values.push(...result.items);
    cursor = result.pageInfo.nextCursor ?? undefined;
    if (!cursor) break;
  }
  return values;
}

export async function allBanners(search = ''): Promise<S['MerchandisingBannerListItem'][]> {
  const values: S['MerchandisingBannerListItem'][] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page += 1) {
    const result = await api.call('admin.banner.list', {
      query: { limit: 100, ...(search ? { q: search } : {}), ...(cursor ? { cursor } : {}) },
    });
    values.push(...result.items);
    cursor = result.pageInfo.nextCursor ?? undefined;
    if (!cursor) break;
  }
  return values;
}

export async function allBannerLists(search = ''): Promise<S['MerchandisingBannerListAdmin'][]> {
  const values: S['MerchandisingBannerListAdmin'][] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page += 1) {
    const result = await api.call('admin.bannerList.list', {
      query: { limit: 100, ...(search ? { q: search } : {}), ...(cursor ? { cursor } : {}) },
    });
    values.push(...result.items);
    cursor = result.pageInfo.nextCursor ?? undefined;
    if (!cursor) break;
  }
  return values;
}

export async function allLandings(search = ''): Promise<S['MerchandisingLandingListItem'][]> {
  const values: S['MerchandisingLandingListItem'][] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page += 1) {
    const result = await api.call('admin.landing.list', {
      query: { limit: 100, ...(search ? { q: search } : {}), ...(cursor ? { cursor } : {}) },
    });
    values.push(...result.items);
    cursor = result.pageInfo.nextCursor ?? undefined;
    if (!cursor) break;
  }
  return values;
}
