import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('Search entry is canonicalized to discovery without disrupting parameterized result URLs', () => {
  const route = readFileSync('app/search/page.tsx', 'utf8');
  const discover = readFileSync('app/search/discover/page.tsx', 'utf8');
  assert.match(route, /!value\.query\.trim\(\)/);
  assert.match(route, /Object\.keys\(params\)\.every\(\(key\) => key === 'q'\)/);
  assert.match(route, /permanentRedirect\('\/search\/discover'\)/);
  assert.match(route, /<SearchResultsClient value=\{value\}/);
  assert.match(route, /robots: \{ index: false, follow: true \}/);
  assert.match(discover, /index: false/);
  assert.match(discover, /<SearchDiscovery/);
});

await test('Search discovery distinguishes curated category suggestions from user popularity', () => {
  const source = readFileSync('src/search/SearchDiscovery.tsx', 'utf8');
  assert.match(source, /<h2>عبارت‌های پیشنهادی<\/h2>/);
  assert.match(source, /نه تعداد جستجوهای کاربران/);
  assert.doesNotMatch(source, /<h2>جستجوهای پرطرفدار<\/h2>/);
  assert.match(source, /'storefront\.search\.suggestions'/);
  assert.match(source, /className="search-discovery__all"/);
});

await test('Search results preserve filters and provide accessible recovery without a blank-results loop', () => {
  const results = readFileSync('src/search/SearchResults.tsx', 'utf8');
  const client = readFileSync('src/search/SearchResultsClient.tsx', 'utf8');
  const css = readFileSync('src/search/search.css', 'utf8');
  assert.match(results, /activeFilterCount > 0 && <small>/);
  assert.match(results, /href="\/categories">مرور دسته‌بندی‌های محصولات/);
  assert.match(client, /setRetry\(\(count\) => count \+ 1\)/);
  assert.match(client, /aria-busy="true"/);
  assert.match(client, /'\/search\/discover\?q='/);
  assert.doesNotMatch(client, /<p>\{error\}<\/p>/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});
