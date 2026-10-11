import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MobileSheetDetails } from '../src/product-discovery/MobileSheetDetails.js';

const source = readFileSync('src/product-discovery/MobileSheetDetails.tsx', 'utf8');
const styles = readFileSync('src/product-discovery/mobile-sheet.css', 'utf8');
const listing = readFileSync('src/CommerceDocument.tsx', 'utf8');
const sort = readFileSync('src/product-discovery/DiscoverySort.tsx', 'utf8');

await test('category, brand and sorting use the same native disclosure interaction', () => {
  assert.equal(
    (listing.match(/<MobileSheetDetails className="plp-filter-panel"/g) ?? []).length,
    2,
  );
  assert.match(sort, /<MobileSheetDetails className="discovery-sort-mobile"/);
  assert.match(source, /onToggle=\{\(event\) => setOpen\(event\.currentTarget\.open\)\}/);
});

await test('disclosure SSR keeps summary first and renders a non-interactive backdrop after content', () => {
  const html = renderToStaticMarkup(
    createElement(
      MobileSheetDetails,
      { className: 'plp-filter-panel', title: 'فیلترها', children: null },
      createElement('summary', null, 'فیلترها'),
      createElement('div', { className: 'plp-filter-panel__body' }, 'محتوا'),
    ),
  );
  assert.match(html, /<details class="plp-filter-panel mobile-sheet"><summary>/);
  assert.match(html, /plp-filter-panel__body[\s\S]*mobile-sheet__backdrop/);
  assert.match(html, /class="mobile-sheet__backdrop" aria-hidden="true"/);
});

await test('mobile modal locks and restores page scroll and traps keyboard focus', () => {
  assert.match(source, /document\.body\.style\.position = 'fixed'/);
  assert.match(source, /document\.body\.style\.top = `-\$\{scrollY\}px`/);
  assert.match(source, /document\.documentElement\.style\.overflow = 'hidden'/);
  assert.match(source, /Object\.assign\(document\.body\.style, previousBody\)/);
  assert.match(source, /window\.scrollTo\(0, scrollY\)/);
  assert.match(source, /event\.key === 'Escape'/);
  assert.match(source, /event\.key !== 'Tab'/);
  assert.match(source, /event\.stopPropagation\(\)/);
});

await test('scroll stays inside the sheet and brand remains inline when expanded', () => {
  assert.match(styles, /block-size: 100dvh/);
  assert.match(styles, /overflow-y: auto/);
  assert.match(styles, /overscroll-behavior: contain/);
  assert.match(styles, /-webkit-overflow-scrolling: touch/);
  assert.match(styles, /\.mobile-sheet\[open\] \.brand-facet\[open\]/);
  assert.match(styles, /touch-action: pan-y/);
});
