import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PurchaseProgress } from '../src/cart/PurchaseProgress.js';

await test('purchase progress keeps every step name available to assistive technology', () => {
  const markup = renderToStaticMarkup(createElement(PurchaseProgress, { active: 'details' }));
  assert.match(markup, /aria-label="مراحل خرید"/);
  assert.match(markup, /aria-current="step"/);
  assert.match(markup, /سبد خرید/);
  assert.match(markup, /اطلاعات دریافت‌کننده/);
  assert.match(markup, /ارسال و مرور سفارش/);
  assert.match(markup, /purchase-progress__label/);
});

await test('commerce controls preserve the shared 44px minimum touch-target token', () => {
  const cart = readFileSync('src/cart/cart.css', 'utf8');
  const theme = readFileSync('src/ui/storefront-theme.css', 'utf8');
  const polish = readFileSync('src/ui/storefront-polish.css', 'utf8');

  assert.match(
    cart,
    /\.cart-quantity__button[\s\S]*?min-block-size:\s*var\(--control-min-block-size\)/,
  );
  assert.match(
    cart,
    /\.cart-line__remove[\s\S]*?min-block-size:\s*var\(--control-min-block-size\)/,
  );
  assert.match(
    theme,
    /\.cart-action--compact \.cart-action__primary[\s\S]*?min-block-size:\s*var\(--control-min-block-size\)/,
  );
  assert.match(
    polish,
    /\.cart-action--compact \.cart-action__primary[\s\S]*?min-block-size:\s*var\(--control-min-block-size\)/,
  );
  assert.doesNotMatch(theme, /\.cart-line__actions button\s*\{/);
});
