import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

await test('mobile navigation uses five RTL routes, real brand asset and live cart badge', () => {
  const navigation = readFileSync('src/shell/MobileBottomNavigation.tsx', 'utf8');
  const css = readFileSync('src/shell/mobile-navigation.css', 'utf8');
  assert.deepEqual(
    [...navigation.matchAll(/href="(\/[^"]*)"/g)].map((match) => match[1]),
    ['/categories', '/cart', '/', '/blog', '/account'],
  );
  assert.match(navigation, /useCartBadgeCount\(\)/);
  assert.match(navigation, /aria-current=/);
  assert.match(navigation, /startsWith\('\/product-category\/'\)/);
  assert.match(navigation, /startsWith\('\/account\/'\)/);
  assert.match(navigation, /approved-mark\.webp/);
  assert.ok(existsSync('public/brand/approved-mark.webp'));
  assert.match(css, /grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
  // The five destinations share a fixed-height glyph row and label row.
  // The center emblem is larger but its center must align with the other icons.
  assert.equal((navigation.match(/className="shell-mobile-nav__icon"/g) ?? []).length, 5);
  assert.match(css, /align-items: stretch;/);
  assert.match(css, /grid-template-rows: 2\.5rem minmax\(1rem, auto\);/);
  assert.match(css, /\.shell-mobile-nav__icon\s*\{[^}]*place-items: center;/s);
  assert.match(css, /\.shell-mobile-nav__item > span:last-child\s*\{[^}]*place-items: center;/s);
  assert.match(css, /block-size: 100%/);
  assert.doesNotMatch(navigation, /shell-mobile-nav__surface|viewBox="0 0 390 118"/);
  assert.doesNotMatch(css, /shell-mobile-nav__surface|semicircular|notch/);
  assert.doesNotMatch(css, /shell-mobile-nav::before/);
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /shell-mobile-nav__item\[aria-current='page'\]/);
  assert.match(css, /min-block-size: 44px/);
  assert.match(css, /--mobile-nav-height: 4\.75rem/);
  assert.ok(
    css.includes('block-size: calc(var(--mobile-nav-height) + env(safe-area-inset-bottom, 0px))'),
  );
  assert.ok(
    css.includes(
      'padding-block-end: calc(var(--mobile-nav-height) + 1rem + env(safe-area-inset-bottom, 0px))',
    ),
  );
  assert.match(navigation, /<span>دسته‌بندی‌ها<\/span>/);
});

await test('mobile search morph preserves accessible discovery and scroll stability', () => {
  const search = readFileSync('src/shell/HeaderSearch.tsx', 'utf8');
  const css = readFileSync('src/shell/mobile-navigation.css', 'utf8');
  assert.match(search, /window\.scrollY > \(current \? 64 : 96\)/);
  assert.match(search, /requestAnimationFrame\(syncScroll\)/);
  assert.match(search, /addEventListener\('scroll', onScroll, \{ passive: true \}\)/);
  assert.match(search, /data-mobile-expanded=/);
  assert.match(search, /scrolled \|\| manuallyOpen \|\| focused/);
  assert.match(search, /tabIndex=\{mobileExpanded \? -1 : undefined\}/);
  assert.match(search, /aria-controls=\{formId\}/);
  assert.match(search, /role="combobox"/);
  assert.match(search, /aria-activedescendant=/);
  assert.match(css, /block-size: 4\.35rem;\s*min-block-size: 4\.35rem;/);
  assert.match(css, /inline-size 360ms cubic-bezier/);
  assert.match(css, /inset-block-start: 50%;/);
  assert.match(css, /inset-block-end: auto;/);
  // Absolute search must not retain shell.css's grid-row: 2, which anchors it
  // below the actual header even when its CSS inset is set to 50%.
  assert.match(css, /\.shell-search-wrap\s*\{[^}]*grid-row: auto;[^}]*grid-column: auto;/s);
  assert.match(css, /grid-template-columns: 3\.05rem minmax\(0, 1fr\)/);
  assert.match(css, /\.shell-search-wrap \.shell-search input\s*\{[^}]*grid-column: 2;/s);
  assert.match(css, /\.shell-search-wrap \.shell-search button\s*\{[^}]*grid-column: 1;/s);
  assert.match(css, /\.shell-search-wrap \.shell-search input:focus-visible,/);
  assert.match(search, /if \(event.key === 'Escape'\)/);
  assert.match(css, /inline-size: calc\(\s*100% - max\(var\(--layout-gutter\)/);
  assert.match(
    css,
    /shell-header__inner:has\(\.shell-search-wrap\[data-mobile-expanded='true'\]\)/,
  );
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(css, /storefront-search-field-in|storefront-search-surface-in/);
  assert.doesNotMatch(css, /shell-search \{\s*display: none;/);
});

await test('restock is hidden from PDP and account but not removed from service code', () => {
  const pdp = readFileSync('src/pdp/PdpPresentation.tsx', 'utf8');
  const account = readFileSync('src/account/AccountClient.tsx', 'utf8');
  assert.doesNotMatch(pdp, /BackInStockButton/);
  assert.doesNotMatch(account, /BackInStockAccountList|#restock/);
  assert.ok(existsSync('src/back-in-stock/BackInStock.tsx'));
  assert.ok(existsSync('app/cart/page.tsx'), 'cart remains a standalone route');
});
