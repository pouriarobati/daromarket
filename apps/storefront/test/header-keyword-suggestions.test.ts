import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('search dropdown puts all-results at option zero and never presents product cards', () => {
  const source = readFileSync('src/shell/HeaderSearch.tsx', 'utf8');
  assert.match(source, /items\.push\(\{[\s\S]*?kind: 'all'/);
  assert.match(source, /\['all', 'keyword', 'brand', 'top'\]/);
  assert.doesNotMatch(source, /suggestions\.products|kind: 'product'|labels\.product/);
  assert.match(source, /\[\.\.\.query\]\.length >= 2/);
});

await test('search focus requests catalog keywords, and typed search uses suggestions API', () => {
  const source = readFileSync('src/shell/HeaderSearch.tsx', 'utf8');
  assert.match(source, /'storefront\.search\.topKeywords'/);
  assert.match(source, /'storefront\.search\.suggestions'/);
  assert.match(source, /action="\/search" method="get"/);
  assert.match(source, /name="q"/);
  assert.match(source, /encodeURIComponent\(term\)/);
});
