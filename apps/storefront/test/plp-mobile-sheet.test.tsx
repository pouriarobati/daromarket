import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MobileSheetDetails } from '../src/product-discovery/MobileSheetDetails.js';
import { PlpFilterPanel } from '../src/CommerceDocument.js';

const source = readFileSync('src/product-discovery/MobileSheetDetails.tsx', 'utf8');
const styles = readFileSync('src/product-discovery/mobile-sheet.css', 'utf8');
const listing = readFileSync('src/CommerceDocument.tsx', 'utf8');
const sort = readFileSync('src/product-discovery/DiscoverySort.tsx', 'utf8');

await test('category and brand use a persistent desktop rail and mobile disclosure', () => {
  assert.equal(
    (listing.match(/<PlpFilterPanel activeFilterCount=\{activeFilterCount\}>/g) ?? []).length,
    2,
  );
  assert.match(listing, /<section className="plp-filter-panel plp-filter-panel--desktop"/);
  assert.match(listing, /className="plp-filter-panel plp-filter-panel--mobile"/);
  assert.match(sort, /<MobileSheetDetails className="discovery-sort-mobile"/);
  assert.match(source, /onToggle=\{\(event\) => setOpen\(event\.currentTarget\.open\)\}/);
});

await test('PLP SSR renders accessible desktop controls without opening the mobile sheet', () => {
  const html = renderToStaticMarkup(
    createElement(PlpFilterPanel, {
      activeFilterCount: 1,
      children: createElement(
        'label',
        null,
        createElement('input', { type: 'checkbox', name: 'availability' }),
        'فقط موجود',
      ),
    }),
  );
  assert.match(html, /<section class="plp-filter-panel plp-filter-panel--desktop"/);
  assert.match(
    html,
    /<details class="plp-filter-panel plp-filter-panel--mobile mobile-sheet"><summary>/,
  );
  assert.equal((html.match(/name="availability"/g) ?? []).length, 2);
  assert.doesNotMatch(html, /<details[^>]*\sopen(?:\s|>)/);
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

await test('mobile modal uses shared scroll locking and traps keyboard focus', () => {
  assert.match(source, /import \{ lockBackgroundScroll \}/);
  assert.match(source, /const releaseScrollLock = lockBackgroundScroll\(\)/);
  assert.match(source, /releaseScrollLock\(\)/);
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
