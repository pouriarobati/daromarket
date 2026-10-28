import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('desktop and mobile search triggers do not prefetch dynamic RSC payloads', () => {
  const header = readFileSync('src/shell/HeaderSearch.tsx', 'utf8');
  assert.equal((header.match(/prefetch=\{false\}/g) ?? []).length, 2);
  assert.match(
    header,
    /className="shell-search__mobile-trigger"\s+href=\{destination\}\s+prefetch=\{false\}/,
  );
  assert.match(
    header,
    /className="shell-search shell-search__link"\s+href=\{destination\}\s+prefetch=\{false\}/,
  );
});

await test('homepage does not print swipe-instruction text', () => {
  const page = readFileSync('src/home/Homepage.tsx', 'utf8');
  assert.doesNotMatch(page, /برای دیدن محصولات بیشتر ورق بزنید|home-scroll-hint/);
});

await test('readings shelf retains swipe behavior without a visible native scrollbar', () => {
  const css = readFileSync('src/content/content.css', 'utf8');
  assert.match(css, /\.home-readings__grid \{[^}]*overflow-x: auto;[^}]*scrollbar-width: none;/);
  assert.match(css, /\.home-readings__grid::-webkit-scrollbar \{\s*display: none;/);
});

await test('mobile search and PLPs share one sort/filter access point', () => {
  const search = readFileSync('src/search/SearchResults.tsx', 'utf8');
  const listing = readFileSync('src/CommerceDocument.tsx', 'utf8');
  const sort = readFileSync('src/product-discovery/DiscoverySort.tsx', 'utf8');
  assert.match(search, /<DiscoverySortChoices/);
  assert.equal((listing.match(/<DiscoverySortChoices/g) ?? []).length, 2);
  assert.match(sort, /export function DiscoverySortChoices/);
  assert.doesNotMatch(search, /بازه نتایج:|حداقل قیمت \(تومان\)|حداکثر قیمت \(تومان\)/);
});
