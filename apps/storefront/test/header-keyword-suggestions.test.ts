import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('header opens a dedicated search route without focus-based redirection', () => {
  const header = readFileSync('src/shell/HeaderSearch.tsx', 'utf8');
  assert.match(header, /href=\{destination\}/);
  assert.match(header, /'\/search\/discover'/);
  assert.doesNotMatch(header, /window\.location\.assign|browserCommerceClient|onFocus=/);
});

await test('typed discovery shows all-results first and uses text suggestions without product cards', () => {
  const source = readFileSync('src/search/SearchDiscovery.tsx', 'utf8');
  assert.match(source, /'storefront\.search\.topKeywords'/);
  assert.match(source, /'storefront\.search\.suggestions'/);
  assert.match(source, /className="search-discovery__all"/);
  assert.ok(source.indexOf('className="search-discovery__all"') < source.indexOf('{keywords'));
  assert.doesNotMatch(source, /suggestions\.products|kind: 'product'/);
});
