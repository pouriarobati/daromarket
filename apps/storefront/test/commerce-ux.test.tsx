import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PurchaseProgress } from '../src/cart/PurchaseProgress.js';
import { CartPage } from '../src/cart/CartPage.js';

await test('purchase progress keeps every step name available to assistive technology', () => {
  const markup = renderToStaticMarkup(createElement(PurchaseProgress, { active: 'details' }));
  assert.match(markup, /aria-label="مراحل خرید"/);
  assert.match(markup, /aria-current="step"/);
  assert.match(markup, /سبد خرید/);
  assert.match(markup, /اطلاعات دریافت‌کننده/);
  assert.match(markup, /ارسال و مرور سفارش/);
  assert.match(markup, /purchase-progress__label/);
});

await test('cart loading state retains the page heading and checkout progress', () => {
  const markup = renderToStaticMarkup(createElement(CartPage));
  assert.equal((markup.match(/<h1\b/g) ?? []).length, 1);
  assert.match(markup, /id="cart-heading">سبد خرید<\/h1>/);
  assert.match(markup, /aria-label="مراحل خرید"/);
  assert.match(markup, /در حال دریافت سبد خرید/);
});

await test('commerce controls preserve the shared 44px minimum touch-target token', () => {
  const cart = readFileSync('src/cart/cart.css', 'utf8');
  const cartAction = readFileSync('src/cart/cart-action.css', 'utf8');

  assert.match(
    cart,
    /\.cart-quantity__button[\s\S]*?min-block-size:\s*var\(--control-min-block-size\)/,
  );
  assert.match(
    cart,
    /\.cart-line__remove[\s\S]*?min-block-size:\s*var\(--control-min-block-size\)/,
  );
  assert.match(
    cartAction,
    /\.cart-action--compact \.cart-action__primary[\s\S]*?min-block-size:\s*var\(--control-min-block-size\)/,
  );
  assert.doesNotMatch(cartAction, /\.cart-line__actions button\s*\{/);
});
