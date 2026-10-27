import assert from 'node:assert/strict';
import test from 'node:test';
import { homepagePublicationWarnings } from '../src/merchandising/homeCompositionPolicy.js';

await test('homepage cannot appear ready when no enabled sections exist', () => {
  assert.match(homepagePublicationWarnings([])[0] ?? '', /هیچ سکشن فعالی/);
  assert.match(
    homepagePublicationWarnings([
      { sectionType: 'category_row', enabled: false, categoryIds: ['x'] },
    ])[0] ?? '',
    /هیچ سکشن فعالی/,
  );
});

await test('homepage publication warnings identify enabled but unconfigured sections', () => {
  const warnings = homepagePublicationWarnings([
    { sectionType: 'product_collection', enabled: true, productCollectionId: null },
    { sectionType: 'banner', enabled: true, bannerIds: [] },
    { sectionType: 'category_row', enabled: true, categoryIds: ['cat'] },
    { sectionType: 'readings', enabled: false, readingsSource: 'manual', readingArticleIds: [] },
  ]);
  assert.equal(warnings.length, 2);
  assert.match(warnings[0] ?? '', /سکشن ۱.*پروداکت کالکشن/);
  assert.match(warnings[1] ?? '', /سکشن ۲.*بنری/);
});

await test('dynamic readings and populated sections do not trigger spurious warnings', () => {
  assert.deepEqual(
    homepagePublicationWarnings([
      { sectionType: 'readings', enabled: true, readingsSource: 'latest' },
      { sectionType: 'brand_row', enabled: true, brandIds: [] },
      { sectionType: 'category_row', enabled: true, categoryIds: [] },
      { sectionType: 'mega_banner', enabled: true, bannerIds: ['banner-1'] },
    ]),
    [],
  );
});
