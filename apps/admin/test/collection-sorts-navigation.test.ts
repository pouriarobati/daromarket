import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('collection sort modes expose zero-percent discounts and thirty-day sales', () => {
  const collection = readFileSync('src/merchandising/CollectionsAdmin.tsx', 'utf8');
  const openapi = JSON.parse(readFileSync('../../packages/api-contracts/openapi.json', 'utf8')) as {
    components: { schemas: Record<string, { properties: { sortMode: { enum: string[] } } }> };
  };
  assert.equal((collection.match(/<option value="discount_asc">/g) ?? []).length, 2);
  assert.equal((collection.match(/<option value="best_selling">/g) ?? []).length, 2);
  for (const schema of [
    'ProductCollectionCreate',
    'ProductCollectionPatch',
    'ProductCollectionAdmin',
  ]) {
    const modes = openapi.components.schemas[schema]!.properties.sortMode.enum;
    assert.ok(modes.includes('discount_asc'));
    assert.ok(modes.includes('best_selling'));
  }
});

await test('collection editor anchors reference real target elements', () => {
  const collection = readFileSync('src/merchandising/CollectionsAdmin.tsx', 'utf8');
  const css = readFileSync('src/styles/30-editors-merchandising.css', 'utf8');
  for (const id of ['collection-sources', 'collection-lifecycle']) {
    assert.match(collection, new RegExp('href="#' + id + '"'));
    assert.match(collection, new RegExp('id="' + id + '"'));
  }
  assert.match(css, /\.collection-anchor-target\s*\{[^}]*scroll-margin-block-start/);
});

await test('collection create and edit expose two submit buttons for one save action', () => {
  const collection = readFileSync('src/merchandising/CollectionsAdmin.tsx', 'utf8');
  const form = readFileSync('src/merchandising/AdminUi.tsx', 'utf8');
  assert.equal((collection.match(/showTopSubmit/g) ?? []).length, 2);
  assert.match(collection, /label="ذخیره کالکشن"/);
  assert.match(
    collection,
    /selection:\s*\{ productIds, brandIds, categoryIds, collectionIds, searchQueries \}/,
  );
  assert.doesNotMatch(collection, /label="ذخیره انتخاب محصولات"/);
  assert.match(form, /showTopSubmit\s*&&\s*\(/);
  assert.match(form, /<button type="submit" className="button button--primary">/);
});
