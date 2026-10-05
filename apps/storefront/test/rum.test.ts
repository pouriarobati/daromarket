import test from 'node:test';
import assert from 'node:assert/strict';
import { loadStorefrontRelease } from '../src/config/server.js';
import { rumDeviceClass, rumNavigationType, rumRouteClass } from '../src/analytics/rum.js';

await test('RUM route classification emits only bounded route classes', () => {
  assert.equal(rumRouteClass('/'), 'home');
  assert.equal(rumRouteClass('/product/very-sensitive-product-slug'), 'product');
  assert.equal(rumRouteClass('/product-category/skincare'), 'category');
  assert.equal(rumRouteClass('/brand/example'), 'brand');
  assert.equal(rumRouteClass('/collection/00000000-0000-4000-8000-000000000001'), 'collection');
  assert.equal(rumRouteClass('/search'), 'search');
  assert.equal(rumRouteClass('/checkout'), 'checkout');
  assert.equal(rumRouteClass('/something-private-looking'), 'other');
});

await test('RUM device classification follows Storefront 48rem and 64rem breakpoints', () => {
  assert.equal(rumDeviceClass(320), 'mobile');
  assert.equal(rumDeviceClass(767), 'mobile');
  assert.equal(rumDeviceClass(768), 'tablet');
  assert.equal(rumDeviceClass(1023), 'tablet');
  assert.equal(rumDeviceClass(1024), 'desktop');
});

await test('RUM navigation type normalizes browser and Web Vitals values', () => {
  assert.equal(rumNavigationType('navigate'), 'navigate');
  assert.equal(rumNavigationType('reload'), 'reload');
  assert.equal(rumNavigationType('back-forward'), 'back_forward');
  assert.equal(rumNavigationType('back-forward-cache'), 'back_forward');
  assert.equal(rumNavigationType('restore'), 'restore');
  assert.equal(rumNavigationType('unrecognized'), 'unknown');
});

await test('Storefront release dimension is bounded and safe for telemetry', () => {
  assert.equal(loadStorefrontRelease({}), 'local');
  assert.equal(loadStorefrontRelease({ DARO_RELEASE: '2026.10.05-73ffad0' }), '2026.10.05-73ffad0');
  assert.throws(() => loadStorefrontRelease({ DARO_RELEASE: 'release with spaces' }));
  assert.throws(() => loadStorefrontRelease({ DARO_RELEASE: '../secret' }));
  assert.throws(() => loadStorefrontRelease({ DARO_RELEASE: 'x'.repeat(65) }));
});
