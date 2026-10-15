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
  assert.match(css, /block-size: calc\(4\.75rem \+ env\(safe-area-inset-bottom, 0px\)\)/);
  assert.match(css, /padding-block-end: calc\(5\.75rem \+ env\(safe-area-inset-bottom, 0px\)\)/);
  assert.match(navigation, /<span>دسته‌بندی‌ها<\/span>/);
});

await test('mobile search icon expands on scroll without replacing existing accessible suggestions', () => {
  const search = readFileSync('src/shell/HeaderSearch.tsx', 'utf8');
  assert.match(search, /window\.scrollY > 88/);
  assert.match(search, /addEventListener\('scroll', syncScroll, \{ passive: true \}\)/);
  assert.match(search, /data-mobile-expanded=/);
  assert.match(search, /aria-controls=\{formId\}/);
  assert.match(search, /role="combobox"/);
  assert.match(search, /aria-activedescendant=/);
});

await test('restock is hidden from PDP and account but not removed from service code', () => {
  const pdp = readFileSync('src/pdp/PdpPresentation.tsx', 'utf8');
  const account = readFileSync('src/account/AccountClient.tsx', 'utf8');
  assert.doesNotMatch(pdp, /BackInStockButton/);
  assert.doesNotMatch(account, /BackInStockAccountList|#restock/);
  assert.ok(existsSync('src/back-in-stock/BackInStock.tsx'));
  assert.ok(existsSync('app/cart/page.tsx'), 'cart remains a standalone route');
});
