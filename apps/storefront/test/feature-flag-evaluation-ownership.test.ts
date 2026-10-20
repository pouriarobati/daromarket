import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('cart quantity experiment evaluation has one shared owner, not N product-card calls', () => {
  const provider = readFileSync('src/config/FeatureFlags.tsx', 'utf8');
  const card = readFileSync('src/cart/AddToCart.tsx', 'utf8');
  assert.equal((provider.match(/storefront\.feature-flags\.evaluate/g) ?? []).length, 1);
  assert.match(provider, /usePathname\(/);
  assert.match(provider, /result\.flags\.find/);
  assert.match(provider, /adoptAnalyticsSessionId/);
  assert.doesNotMatch(card, /feature-flags\.evaluate/);
  assert.match(card, /quantityControlsEnabled = features\.cartQuantityControls/);
});

await test('a missing experiment preserves the baseline stepper and operational kill still wins', () => {
  const provider = readFileSync('src/config/FeatureFlags.tsx', 'utf8');
  assert.match(provider, /evaluation\?\.version == null \? null : evaluation\.value/);
  assert.match(provider, /value\.cartQuantityControls && experimentQuantityControls !== false/);
});
