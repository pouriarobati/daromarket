import type { components } from '@daromarket/api-client';
import { HOMEPAGE_COMPOSITION_POLICY } from './homeCompositionPolicy.js';

type S = components['schemas'];
export type HomeSectionType = S['HomeSectionWrite']['sectionType'];
export type HomeSectionWrite = S['HomeSectionWrite'];

export type HomeComposerResources = {
  collections: S['ProductCollectionAdmin'][];
  banners: S['MerchandisingBannerListItem'][];
  bannerLists: S['MerchandisingBannerListAdmin'][];
  landings: S['MerchandisingLandingListItem'][];
  brands: S['BrandAdmin'][];
  categories: S['CategoryAdmin'][];
  contentArticles: S['AdminArticleListItem'][];
  contentCategories: S['ContentTaxonomyItem'][];
  contentTags: S['ContentTaxonomyItem'][];
};

export type HomeResourceOption = { id: string; label: string };

export const homeSectionLabels: Record<HomeSectionType, string> = {
  mega_banner: 'مگابنر',
  banner: 'بنر',
  banner_list: 'بنر لیست',
  product_collection: 'پروداکت کالکشن',
  landing_row: 'لندینگ سکشن',
  category_row: 'ردیف کتگوری',
  brand_row: 'ردیف برند',
  readings: 'خواندنی‌ها',
};

export function emptyHomeSection(sectionType: HomeSectionType): HomeSectionWrite {
  return {
    sectionType,
    title: null,
    enabled: true,
    maxItems: null,
    productCollectionId: null,
    bannerListId: null,
    bannerIds: [],
    landingIds: [],
    brandIds: [],
    categoryIds: [],
    readingsSource: sectionType === 'readings' ? 'latest' : null,
    readingArticleIds: [],
    readingCategoryId: null,
    readingTagId: null,
  };
}

export function homeSectionReady(section: HomeSectionWrite): boolean {
  switch (section.sectionType) {
    case 'mega_banner':
      return section.bannerIds.length > 0 && section.bannerIds.length <= 6;
    case 'banner':
      return section.bannerIds.length === 1;
    case 'banner_list':
      return Boolean(section.bannerListId);
    case 'product_collection':
      return Boolean(section.productCollectionId);
    case 'landing_row':
      return section.landingIds.length > 0;
    case 'brand_row':
      return section.brandIds.length <= HOMEPAGE_COMPOSITION_POLICY.sections.brand_row.maxItems;
    case 'category_row':
      return (
        section.categoryIds.length <= HOMEPAGE_COMPOSITION_POLICY.sections.category_row.maxItems
      );
    case 'readings':
      switch (section.readingsSource) {
        case 'latest':
        case 'featured':
          return true;
        case 'manual':
          return (
            (section.readingArticleIds ?? []).length > 0 &&
            (section.readingArticleIds ?? []).length <=
              HOMEPAGE_COMPOSITION_POLICY.sections.readings.maxItems
          );
        case 'category':
          return Boolean(section.readingCategoryId);
        case 'tag':
          return Boolean(section.readingTagId);
        default:
          return false;
      }
  }
}

/** Keep the number of displayed items in sync with larger explicit selections. */
export function preparedHomeSection(section: HomeSectionWrite): HomeSectionWrite {
  const explicitCount =
    section.sectionType === 'mega_banner'
      ? section.bannerIds.length
      : section.sectionType === 'brand_row'
        ? section.brandIds.length
        : section.sectionType === 'category_row'
          ? section.categoryIds.length
          : section.sectionType === 'readings' && section.readingsSource === 'manual'
            ? (section.readingArticleIds ?? []).length
            : 0;
  const rule = HOMEPAGE_COMPOSITION_POLICY.sections[section.sectionType];
  const maxItems =
    explicitCount > rule.defaultItems && explicitCount <= rule.maxItems
      ? explicitCount
      : section.maxItems;
  return {
    ...section,
    maxItems,
    bannerIds: [...section.bannerIds],
    landingIds: [...section.landingIds],
    brandIds: [...section.brandIds],
    categoryIds: [...section.categoryIds],
    readingArticleIds: [...(section.readingArticleIds ?? [])],
  };
}

export function homeResourceOptions(
  sectionType: HomeSectionType,
  resources: HomeComposerResources,
): HomeResourceOption[] {
  switch (sectionType) {
    case 'mega_banner':
    case 'banner':
      return resources.banners
        .filter((item) => item.status === 'active')
        .map((item) => ({ id: item.id, label: item.adminName }));
    case 'banner_list':
      return resources.bannerLists
        .filter((item) => item.status === 'active')
        .map((item) => ({
          id: item.id,
          label: item.adminName + (item.displayName ? ' — ' + item.displayName : ''),
        }));
    case 'product_collection':
      return resources.collections
        .filter((item) => item.status === 'active')
        .map((item) => ({ id: item.id, label: item.adminName }));
    case 'landing_row':
      return resources.landings
        .filter((item) => item.status === 'active')
        .map((item) => ({ id: item.id, label: item.adminName }));
    case 'brand_row':
      return resources.brands
        .filter((item) => item.status === 'active')
        .map((item) => ({ id: item.id, label: item.name }));
    case 'category_row':
      return resources.categories
        .filter((item) => item.status === 'active')
        .map((item) => ({ id: item.id, label: item.name }));
    case 'readings':
      return [];
  }
}

function normalizedSearch(value: string): string {
  return value.trim().replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLocaleLowerCase('fa-IR');
}

export function filterHomeResourceOptions(
  options: readonly HomeResourceOption[],
  query: string,
  selectedIds: readonly string[] = [],
): HomeResourceOption[] {
  const term = normalizedSearch(query);
  if (!term) return [...options];
  return options.filter(
    (option) =>
      selectedIds.includes(option.id) ||
      normalizedSearch(option.label).includes(term) ||
      normalizedSearch(option.id).includes(term),
  );
}

function nameFor(id: string, options: readonly HomeResourceOption[]): string {
  return options.find((option) => option.id === id)?.label ?? 'مرجع خارج از فهرست فعال';
}

function namesFor(ids: readonly string[], options: readonly HomeResourceOption[]): string {
  if (!ids.length) return 'هنوز انتخاب نشده';
  const first = nameFor(ids[0]!, options);
  return ids.length > 1
    ? first + ' و ' + (ids.length - 1).toLocaleString('fa-IR') + ' مورد دیگر'
    : first;
}

export function homeSectionContentLabel(
  section: HomeSectionWrite,
  resources: HomeComposerResources,
): string {
  const options = homeResourceOptions(section.sectionType, resources);
  switch (section.sectionType) {
    case 'mega_banner':
    case 'banner':
      return namesFor(section.bannerIds, options);
    case 'banner_list':
      return section.bannerListId ? nameFor(section.bannerListId, options) : 'هنوز انتخاب نشده';
    case 'product_collection':
      return section.productCollectionId
        ? nameFor(section.productCollectionId, options)
        : 'هنوز انتخاب نشده';
    case 'landing_row':
      return namesFor(section.landingIds, options);
    case 'brand_row':
      return section.brandIds.length ? namesFor(section.brandIds, options) : 'تمام برندهای فعال';
    case 'category_row':
      return section.categoryIds.length
        ? namesFor(section.categoryIds, options)
        : 'تمام کتگوری‌های فعال';
    case 'readings': {
      switch (section.readingsSource) {
        case 'latest':
          return 'آخرین مطالب';
        case 'featured':
          return 'مطالب ویژه';
        case 'manual':
          return (section.readingArticleIds ?? []).length.toLocaleString('fa-IR') + ' مقاله منتخب';
        case 'category':
          return (
            resources.contentCategories.find((item) => item.id === section.readingCategoryId)
              ?.name ?? 'دسته‌بندی انتخاب‌شده'
          );
        case 'tag':
          return (
            resources.contentTags.find((item) => item.id === section.readingTagId)?.name ??
            'تگ انتخاب‌شده'
          );
        default:
          return 'منبع نامشخص';
      }
    }
  }
}
