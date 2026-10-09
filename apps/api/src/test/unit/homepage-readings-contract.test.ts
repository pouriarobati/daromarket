import assert from 'node:assert/strict';
import test from 'node:test';
import { document } from '@daromarket/api-contracts';

await test('homepage write keeps readings configuration optional outside readings sections', () => {
  const schema = document.components.schemas.HomeSectionWrite;

  assert.deepEqual(schema.required, [
    'sectionType',
    'title',
    'enabled',
    'maxItems',
    'productCollectionId',
    'bannerListId',
    'bannerIds',
    'landingIds',
    'brandIds',
    'categoryIds',
  ]);

  assert.ok(schema.properties.readingsSource);
  assert.ok(schema.properties.readingArticleIds);
  assert.ok(schema.properties.readingCategoryId);
  assert.ok(schema.properties.readingTagId);
  assert.ok(schema.properties.sectionType.enum.includes('readings'));
});
