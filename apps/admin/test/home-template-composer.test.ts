import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emptyHomeSection,
  filterHomeResourceOptions,
  homeResourceOptions,
  homeSectionContentLabel,
  homeSectionReady,
  preparedHomeSection,
  type HomeComposerResources,
} from '../src/merchandising/homeTemplateComposerModel.js';

const resources = {
  collections: [
    { id: 'col-1', adminName: 'ویتامین‌ها', status: 'active' },
    { id: 'col-2', adminName: 'غیرفعال', status: 'archived' },
  ],
  banners: [{ id: 'bn-1', adminName: 'بنر اصلی', status: 'active' }],
  bannerLists: [{ id: 'list-1', adminName: 'اسلایدر مکمل‌ها', status: 'active' }],
  landings: [{ id: 'landing-1', adminName: 'برترین برندها', status: 'active' }],
  brands: [{ id: 'brand-1', name: 'برند یک', status: 'active' }],
  categories: [{ id: 'category-1', name: 'مکمل‌ها', status: 'active' }],
  contentArticles: [],
  contentCategories: [{ id: 'article-category', name: 'سلامت', active: true }],
  contentTags: [],
} as unknown as HomeComposerResources;

await test('composer requires bound content for the five merchandising section types', () => {
  for (const sectionType of [
    'mega_banner',
    'banner',
    'banner_list',
    'product_collection',
    'landing_row',
  ] as const) {
    assert.equal(homeSectionReady(emptyHomeSection(sectionType)), false, sectionType);
  }
  assert.equal(homeSectionReady({ ...emptyHomeSection('banner'), bannerIds: ['bn-1'] }), true);
  assert.equal(homeSectionReady({ ...emptyHomeSection('mega_banner'), bannerIds: ['bn-1'] }), true);
  assert.equal(
    homeSectionReady({ ...emptyHomeSection('product_collection'), productCollectionId: 'col-1' }),
    true,
  );
  assert.equal(
    homeSectionReady({ ...emptyHomeSection('banner_list'), bannerListId: 'list-1' }),
    true,
  );
  assert.equal(
    homeSectionReady({ ...emptyHomeSection('landing_row'), landingIds: ['landing-1'] }),
    true,
  );
});

await test('composer retains existing optional category and brand semantics', () => {
  assert.equal(homeSectionReady(emptyHomeSection('brand_row')), true);
  assert.equal(homeSectionReady(emptyHomeSection('category_row')), true);
  assert.equal(
    homeSectionContentLabel(emptyHomeSection('category_row'), resources),
    'تمام کتگوری‌های فعال',
  );
});

await test('readings composer validates source configuration before adding', () => {
  assert.equal(homeSectionReady(emptyHomeSection('readings')), true);
  assert.equal(
    homeSectionReady({ ...emptyHomeSection('readings'), readingsSource: 'manual' }),
    false,
  );
  assert.equal(
    homeSectionReady({
      ...emptyHomeSection('readings'),
      readingsSource: 'manual',
      readingArticleIds: ['article-1'],
    }),
    true,
  );
  assert.equal(
    homeSectionReady({
      ...emptyHomeSection('readings'),
      readingsSource: 'category',
      readingCategoryId: 'article-category',
    }),
    true,
  );
  assert.equal(
    homeSectionReady({
      ...emptyHomeSection('readings'),
      readingsSource: 'category',
    }),
    false,
  );
});

await test('admin source search handles Persian variants and preserves the selected option', () => {
  const options = [
    { id: 'one', label: 'کالای یکتا' },
    { id: 'two', label: 'بنر عربی كالا' },
    { id: 'three', label: 'محصول دیگر' },
  ];
  assert.deepEqual(
    filterHomeResourceOptions(options, 'كالا').map((item) => item.id),
    ['one', 'two'],
  );
  assert.deepEqual(
    filterHomeResourceOptions(options, 'not-found', ['three']).map((item) => item.id),
    ['three'],
  );
  assert.deepEqual(
    filterHomeResourceOptions(options, 'TWO').map((item) => item.id),
    ['two'],
  );
});

await test('composer shows every explicitly selected item when selection exceeds default display count', () => {
  const banners = ['a', 'b', 'c', 'd', 'e'];
  const prepared = preparedHomeSection({
    ...emptyHomeSection('mega_banner'),
    bannerIds: banners,
  });
  assert.equal(prepared.maxItems, 5);
  assert.deepEqual(prepared.bannerIds, banners);
  assert.notEqual(prepared.bannerIds, banners);

  const categoryIds = Array.from({ length: 17 }, (_, index) => 'cat-' + index);
  assert.equal(
    preparedHomeSection({
      ...emptyHomeSection('category_row'),
      categoryIds,
    }).maxItems,
    17,
  );
  assert.equal(
    homeSectionReady({
      ...emptyHomeSection('readings'),
      readingsSource: 'manual',
      readingArticleIds: Array.from({ length: 13 }, (_, index) => 'post-' + index),
    }),
    false,
  );
});

await test('content options exclude inactive items and summaries identify a connected resource', () => {
  assert.deepEqual(homeResourceOptions('product_collection', resources), [
    { id: 'col-1', label: 'ویتامین‌ها' },
  ]);
  assert.equal(
    homeSectionContentLabel(
      { ...emptyHomeSection('product_collection'), productCollectionId: 'col-1' },
      resources,
    ),
    'ویتامین‌ها',
  );
  assert.equal(
    homeSectionContentLabel(
      { ...emptyHomeSection('landing_row'), landingIds: ['landing-1'] },
      resources,
    ),
    'برترین برندها',
  );
  assert.equal(
    homeSectionContentLabel(
      { ...emptyHomeSection('product_collection'), productCollectionId: 'missing' },
      resources,
    ),
    'مرجع خارج از فهرست فعال',
  );
});
