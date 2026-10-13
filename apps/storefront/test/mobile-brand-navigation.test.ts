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
  assert.match(navigation, /shell-mobile-nav__surface/);
  assert.match(navigation, /viewBox="0 0 390 118"/);
  assert.match(css, /shell-mobile-nav__surface/);
  assert.doesNotMatch(css, /shell-mobile-nav::before/);
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(
    css,
    /shell-mobile-nav__item:not\(\.shell-mobile-nav__home\)\[aria-current='page'\]::before/,
  );
  assert.match(css, /block-size: calc\(6\.5rem \+ env\(safe-area-inset-bottom, 0px\)\)/);
  assert.match(css, /padding-block-end: calc\(5\.875rem \+ env\(safe-area-inset-bottom, 0px\)\)/);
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
