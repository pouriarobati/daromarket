import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lockBackgroundScroll } from '../src/ui/overlay-scroll-lock.js';

const search = readFileSync('src/search/SearchResults.tsx', 'utf8');
const quickView = readFileSync('src/product-discovery/ProductQuickView.tsx', 'utf8');
const searchCss = readFileSync('src/search/search.css', 'utf8');
const sheetCss = readFileSync('src/product-discovery/mobile-sheet.css', 'utf8');
const quickViewCss = readFileSync('src/product-discovery/product-quick-view.css', 'utf8');

await test('search result and no-results filter panels share mobile sheet contract', () => {
  assert.equal((search.match(/<MobileSheetDetails\b/g) ?? []).length, 2);
  assert.match(search, /className="search-filter-panel search-filter-panel--standalone"/);
  assert.match(search, /className="search-filter-panel search-filter-panel--desktop"/);
  assert.match(search, /className="search-filter-panel search-filter-panel--mobile"/);
  assert.match(searchCss, /\.search-filter-panel--desktop\s*\{\s*display: none;/);
  assert.match(
    searchCss,
    /@media \(min-width: 64rem\)[\s\S]*?\.search-filter-panel--desktop\s*\{\s*display: grid;/,
  );
  assert.match(
    searchCss,
    /@media \(min-width: 64rem\)[\s\S]*?\.search-filter-panel--mobile\s*\{\s*display: none;/,
  );
  assert.doesNotMatch(searchCss, /\.search-filter-panel:not\(\[open\]\)/);
  assert.match(sheetCss, /\.mobile-sheet\[open\] > \.search-filters/);
  assert.match(sheetCss, /overscroll-behavior: contain/);
  assert.match(sheetCss, /\.mobile-sheet\[open\] \.brand-facet\[open\]/);
  assert.match(searchCss, /@media \(min-width: 64rem\)/);
});

await test('Quick PDP keeps a native modal and uses the shared scroll lock', () => {
  assert.match(quickView, /dialog\.showModal\(\)/);
  assert.match(quickView, /return lockBackgroundScroll\(\)/);
  assert.match(quickView, /onClose=\{\(\) => setOpen\(false\)\}/);
  assert.match(quickView, /if \(event\.target !== event\.currentTarget\) return/);
  assert.match(
    quickViewCss,
    /\.product-quick-view__scroll \{[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain;[^}]*-webkit-overflow-scrolling: touch/,
  );
});

await test('shared lock preserves page scroll, inline styles and nested ownership', () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const bodyStyle = {
    position: 'relative',
    top: '3px',
    left: '',
    right: '',
    width: 'auto',
    overflow: 'scroll',
  };
  const htmlStyle = { overflow: 'clip' };
  const scrollCalls: Array<[number, number]> = [];
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      scrollX: 4,
      scrollY: 288,
      scrollTo: (x: number, y: number) => scrollCalls.push([x, y]),
    },
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { body: { style: bodyStyle }, documentElement: { style: htmlStyle } },
  });
  try {
    const releaseFirst = lockBackgroundScroll();
    assert.equal(bodyStyle.position, 'fixed');
    assert.equal(bodyStyle.top, '-288px');
    assert.equal(htmlStyle.overflow, 'hidden');

    const releaseSecond = lockBackgroundScroll();
    releaseFirst();
    assert.equal(bodyStyle.position, 'fixed');
    assert.equal(scrollCalls.length, 0);

    releaseSecond();
    releaseSecond();
    assert.equal(bodyStyle.position, 'relative');
    assert.equal(bodyStyle.top, '3px');
    assert.equal(bodyStyle.width, 'auto');
    assert.equal(bodyStyle.overflow, 'scroll');
    assert.equal(htmlStyle.overflow, 'clip');
    assert.deepEqual(scrollCalls, [[4, 288]]);
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});
