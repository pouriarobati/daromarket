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

await test('add button and quantity stepper reserve the same height without shifting ProductCards', () => {
  assert.match(
    cartCss,
    /--cart-action-block-size: calc\(var\(--control-min-block-size\) \+ 2 \* var\(--border-width\)\)/,
  );
  assert.match(
    cartCss,
    /\.cart-action__primary,\s*\.cart-action__secondary\s*\{\s*min-block-size: var\(--cart-action-block-size\)/,
  );
  assert.match(
    cartCss,
    /\.cart-action--compact \.cart-action__primary\s*\{[^}]*min-block-size: var\(--cart-action-block-size\)/,
  );
  assert.match(
    cartCss,
    /\.cart-action__stepper\s*\{[^}]*min-block-size: var\(--cart-action-block-size\)/,
  );
  assert.match(
    cartCss,
    /\.cart-action__stepper-button\s*\{[^}]*min-block-size: var\(--control-min-block-size\)/,
  );
  assert.doesNotMatch(
    cartCss,
    /\.cart-action--compact \.cart-action__primary\s*\{[^}]*min-block-size: var\(--control-min-block-size\)/,
  );
});

await test('quantity stepper presents increase on the RTL right and decrease on the left', () => {
  const source = readFileSync('src/cart/AddToCart.tsx', 'utf8');
  const stepper = source.match(/className="cart-action__stepper"[\s\S]*?<\/div>/)?.[0];
  assert.ok(stepper);
  assert.match(stepper, /dir="rtl"/);
  const increase = stepper.indexOf('aria-label="افزایش تعداد"');
  const count = stepper.indexOf('className="cart-action__quantity"');
  const decrease = stepper.indexOf("aria-label={quantity === 1 ? 'حذف از سبد خرید'");
  assert.ok(increase >= 0 && count > increase && decrease > count);
});

await test('CartPage uses RTL increment-right, decrement-or-remove-left quantity controls', () => {
  const source = readFileSync('src/cart/CartPage.tsx', 'utf8');
  const cartStyles = readFileSync('src/cart/cart.css', 'utf8');
  const stepper = source.match(/className="cart-quantity"[\s\S]*?<\/div>/)?.[0];
  assert.ok(stepper);
  assert.match(stepper, /dir="rtl"/);
  const increase = stepper.indexOf('aria-label={`اضافه کردن تعداد ${item.title}`}');
  const count = stepper.indexOf('className="cart-quantity__value"');
  const decrease = stepper.indexOf('aria-label={\n');
  assert.ok(increase > 0 && count > increase && decrease > count);
  assert.match(stepper, /<Plus aria-hidden="true" \/>/);
  assert.match(stepper, /<Minus aria-hidden="true" \/>/);
  assert.match(stepper, /item.quantity === 1 \|\| item.issue === 'in_store_only'/);
  assert.match(stepper, /void remove\(item.id, item.productId, item.skuId\)/);
  assert.match(stepper, /disabled={Boolean\(busyId\)}/);
  assert.doesNotMatch(source, /className="cart-line__remove"/);
  assert.match(cartStyles, /\.cart-quantity__button--remove\s*\{[^}]*color: var\(--color-danger\)/);
  assert.match(
    cartStyles,
    /@media \(max-width: 48rem\)\s*\{\s*\.cart-line__actions\s*\{\s*grid-template-columns: minmax\(0, 1fr\)/,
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
