import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('the unused cart experiment does not fetch feature flags in the browser', () => {
  const provider = readFileSync('src/config/FeatureFlags.tsx', 'utf8');
  const card = readFileSync('src/cart/AddToCart.tsx', 'utf8');
  assert.doesNotMatch(
    provider,
    /storefront\.feature-flags\.evaluate|browserCommerceClient|usePathname/,
  );
  assert.doesNotMatch(card, /feature-flags\.evaluate/);
  assert.match(provider, /<Features\.Provider value=\{value\}>/);
  assert.match(card, /quantityControlsEnabled = features\.cartQuantityControls/);
});

await test('deployment configuration and the server-side operational kill switch still control the stepper', () => {
  const layout = readFileSync('app/layout.tsx', 'utf8');
  const config = readFileSync('src/config/server.ts', 'utf8');
  assert.match(config, /DARO_STOREFRONT_CART_QUANTITY_CONTROLS/);
  assert.match(layout, /operationalKillActive\(\s*'ops\.kill\.storefront\.cart_quantity_controls'/);
  assert.match(layout, /configuredFeatures\.cartQuantityControls && !quantityControlsKilled/);
});
