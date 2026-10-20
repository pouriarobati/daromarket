import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('collection sort modes expose zero-percent discounts and thirty-day sales', () => {
  const collection = readFileSync('src/merchandising/CollectionsAdmin.tsx', 'utf8');
  const openapi = readFileSync('../../packages/api-contracts/openapi.json', 'utf8');
  assert.equal((collection.match(/<option value="discount_asc">/g) ?? []).length, 2);
  assert.equal((collection.match(/<option value="best_selling">/g) ?? []).length, 2);
  assert.equal((openapi.match(/"discount_asc", "best_selling"/g) ?? []).length, 3);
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
