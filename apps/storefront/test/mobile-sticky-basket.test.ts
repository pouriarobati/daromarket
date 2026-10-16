import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

await test('mobile basket uses only authoritative Cart state and hides outside browsing routes', () => {
  const basket = readFileSync('src/shell/MobileStickyBasket.tsx', 'utf8');
  const shell = readFileSync('src/shell/StorefrontShell.tsx', 'utf8');
  const layout = readFileSync('app/layout.tsx', 'utf8');
  assert.match(basket, /useCartState\(\)/);
  assert.match(basket, /hydrateCartState\(\)/);
  assert.match(
    basket,
    /if \(!isShoppingJourney\(currentPath\) \|\| !hydrated \|\| !cart\) return null;/,
  );
  assert.match(basket, /if \(quantity <= 0\) return null;/);
  assert.match(basket, /totalCartQuantity\(cart\)/);
  assert.match(basket, /cart\.subtotalIrr/);
  assert.match(basket, /cart\.issues\.length/);
  assert.match(basket, /href="\/cart"/);
  assert.doesNotMatch(basket, /sessionStorage|localStorage|cachedBadgeQuantity/);
  assert.match(shell, /<MobileStickyBasket currentPath=\{currentPath\} \/>/);
  assert.match(layout, /mobile-sticky-basket\.css/);
});

await test('basket stays above the navigation without blocking sheets or purchase steps', () => {
  const css = readFileSync('src/shell/mobile-sticky-basket.css', 'utf8');
  const source = readFileSync('src/shell/MobileStickyBasket.tsx', 'utf8');
  assert.match(css, /z-index: calc\(var\(--layer-mobile-nav\) - 1\)/);
  assert.ok(
    css.includes(
      'inset-block-end: calc(var(--mobile-nav-height) + env(safe-area-inset-bottom, 0px))',
    ),
  );
  assert.match(css, /storefront-shell:has\(> \.shell-mobile-basket\)/);
  assert.match(css, /min-block-size: 44px/);
  for (const page of ['cart', 'checkout', 'account', 'login', 'blog', 'product']) {
    assert.doesNotMatch(
      source,
      new RegExp("path\\.startsWith\\('/" + page + "/'\\)|path === '/" + page + "'"),
    );
  }
  assert.match(css, /@media \(max-width: 39\.99rem\)/);
});
