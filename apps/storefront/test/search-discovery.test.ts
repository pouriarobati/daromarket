import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSearchHistory, saveSearchHistory } from '../src/search/search-history.ts';

await test('recent search history is bounded, deduplicated and excludes expired entries', () => {
  const now = 1_800_000_000_000;
  assert.deepEqual(
    parseSearchHistory(
      JSON.stringify([
        { term: 'آهن', at: now - 100 },
        { term: 'آهن', at: now - 120 },
        { term: 'شیر', at: now - 31 * 24 * 60 * 60 * 1000 },
        { term: 'ویتامین', at: now - 400 },
        { term: 'x', at: now - 100 },
      ]),
      now,
    ),
    ['آهن', 'ویتامین'],
  );
  const terms = saveSearchHistory('آهن', ['شیر', 'آهن']);
  assert.deepEqual(terms, ['آهن', 'شیر']);
  assert.equal(saveSearchHistory('x', terms), terms);
});

await test('search discovery is a nonindexed route and category data remains server-derived', () => {
  const page = readFileSync('app/search/discover/page.tsx', 'utf8');
  assert.match(page, /index: false/);
  assert.match(page, /storefront\.catalog\.categories/);
  const header = readFileSync('src/shell/HeaderSearch.tsx', 'utf8');
  assert.match(header, /'\/search\/discover'/);
  assert.match(header, /href=\{destination\}/);
});

await test('typing hides top keywords and history and renders all-results before suggestions', () => {
  const source = readFileSync('src/search/SearchDiscovery.tsx', 'utf8');
  assert.match(source, /hasQuery \? \(/);
  assert.match(source, /className="search-discovery__all"/);
  assert.ok(source.indexOf('className="search-discovery__all"') < source.indexOf('{keywords'));
  assert.doesNotMatch(source, /suggestions\.products/);
  assert.match(source, /عبارت‌های پیشنهادی/);
  assert.match(source, /onClick=\{clearAll\}/);
  assert.match(source, /'storefront\.search\.topKeywords'/);
  assert.match(source, /'storefront\.search\.suggestions'/);
});
