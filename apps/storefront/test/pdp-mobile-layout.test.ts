import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readCss = (path: string) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');

await test('mobile navigation and both purchase docks consume the same nav height', () => {
  const nav = readCss('src/shell/mobile-navigation.css');
  const basket = readCss('src/shell/mobile-sticky-basket.css');
  const pdp = readCss('src/pdp/pdp.css');

  assert.ok(nav.includes('--mobile-nav-height: 4.75rem'));
  assert.ok(nav.includes('block-size: calc(var(--mobile-nav-height) + env(safe-area-inset-bottom'));
  assert.ok(
    basket.includes('inset-block-end: calc(var(--mobile-nav-height) + env(safe-area-inset-bottom'),
  );
  assert.ok(
    pdp.includes(
      'inset-block-end: calc(var(--mobile-nav-height, 4.75rem) + env(safe-area-inset-bottom',
    ),
  );
  assert.ok(!pdp.includes('bottom: calc(8rem'));
});

await test('PDP purchase stays opaque and reserves space for reachable bottom content', () => {
  const css = readCss('src/pdp/pdp.css');
  assert.ok(css.includes('padding-block-end: calc(7rem + env(safe-area-inset-bottom'));
  assert.ok(css.includes('background: var(--color-surface);\n    box-shadow: 0 -8px 18px'));
  assert.ok(css.includes('.pdp-mobile-purchase .cart-action__stepper {\n    min-inline-size: 0;'));
});

await test('PDP mobile identity is compact, tappable and preserves product imagery', () => {
  const css = readCss('src/pdp/pdp.css');
  assert.ok(css.includes('font-size: clamp(1.25rem, 5vw, 1.55rem)'));
  assert.ok(css.includes('min-block-size: 2.75rem;\n    padding: 0;\n    justify-content: center'));
  assert.ok(css.includes('.pdp__picture img {\n    padding: 0.4rem;'));
  assert.ok(css.includes('.pdp-mobile-purchase > p strong bdi {\n    white-space: nowrap;'));
});
