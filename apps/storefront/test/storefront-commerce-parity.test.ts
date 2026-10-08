import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const cartCss = readFileSync('src/cart/cart-action.css', 'utf8');
const cardCss = readFileSync('src/product-discovery/product-card.css', 'utf8');
const quickCss = readFileSync('src/product-discovery/product-quick-view.css', 'utf8');

await test('Product Card prices use Persian-friendly proportional numeral shaping', () => {
  assert.match(
    cardCss,
    /\.product-card__price,[\s\S]*?font-feature-settings: normal;[\s\S]*?font-variant-numeric: normal;[\s\S]*?letter-spacing: normal;[\s\S]*?word-spacing: normal;/,
  );
  assert.match(
    cardCss,
    /\.product-card__price strong[\s\S]*?font-feature-settings: normal;[\s\S]*?font-variant-numeric: normal;[\s\S]*?letter-spacing: normal;[\s\S]*?word-spacing: normal;/,
  );
  assert.match(cardCss, /\.product-card__price bdi[\s\S]*?white-space: nowrap;/);
  assert.doesNotMatch(
    cardCss,
    /\.product-card__price,[\s\S]{0,220}font-variant-numeric: tabular-nums/,
  );
});

await test('compact AddToCart owns the PLP visual treatment for every compact surface', () => {
  assert.match(
    cartCss,
    /\.cart-action--compact \.cart-action__primary[\s\S]*?border-color: color-mix\(in srgb, var\(--color-brand\) 25%, var\(--color-border\)\);[\s\S]*?background: var\(--color-trust-surface\);[\s\S]*?color: var\(--color-brand\);[\s\S]*?box-shadow: none;/,
  );
  assert.match(
    cartCss,
    /\.cart-action__stepper[\s\S]*?color-mix\(in srgb, var\(--color-brand\) 28%, var\(--color-border\)\)[\s\S]*?box-shadow: none;/,
  );
  assert.doesNotMatch(
    cardCss,
    /\.product-card__action-slot \.cart-action__primary\s*\{[\s\S]*?background:/,
  );
});

await test('Quick PDP delegates cart visuals to the shared compact AddToCart contract', () => {
  assert.match(
    quickCss,
    /\.product-quick-view__actions \.cart-action--compact[\s\S]*?grid-area: cart;/,
  );
  assert.doesNotMatch(
    quickCss,
    /\.product-quick-view__actions \.cart-action__stepper(?:-button)?\s*\{/,
  );
  assert.doesNotMatch(quickCss, /#f56a28|#e94a18|#ef5b1e|#d94314|#fff5ef/);
});
