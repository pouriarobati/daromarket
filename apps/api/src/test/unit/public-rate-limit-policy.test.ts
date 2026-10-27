import assert from 'node:assert/strict';
import test from 'node:test';
import { publicTrafficRateLimitPolicy } from '../../http/public-rate-limit-policy.js';

await test('public GET discovery has a bounded independent budget', () => {
  for (const operation of [
    'storefront.route',
    'storefront.home',
    'storefront.navigation',
    'storefront.collection',
    'storefront.catalog.categories',
    'storefront.content.article.get',
    'storefront.content.article.list',
    'storefront.content.sitemap',
    'storefront.seo.sitemap.summary',
    'storefront.seo.sitemap.routes',
    'storefront.product',
    'storefront.product.reviews',
    'storefront.category',
    'storefront.brand',
  ]) {
    assert.deepEqual(publicTrafficRateLimitPolicy('GET', operation), {
      scope: 'public.discovery.network',
      maximum: 12_000,
    });
  }
});

await test('feature flag GET evaluation has its own bounded presentation budget', () => {
  assert.deepEqual(publicTrafficRateLimitPolicy('GET', 'storefront.feature-flags.evaluate'), {
    scope: 'public.presentation.network',
    maximum: 12_000,
  });
});

await test('commerce reads cannot exhaust cart, checkout or shipping mutations', () => {
  for (const [operation, scope] of [
    ['storefront.cart.get', 'cart'],
    ['storefront.checkout.get', 'checkout'],
    ['storefront.shipping.options', 'shipping'],
    ['storefront.customer.session', 'customer'],
    ['storefront.geo.provinces', 'geo'],
    ['storefront.geo.cities', 'geo'],
    ['storefront.customer.order.list', 'customer'],
    ['storefront.search.suggestions', 'search'],
  ] as const) {
    assert.deepEqual(publicTrafficRateLimitPolicy('GET', operation), {
      scope: 'public.' + scope + '.read.network',
      maximum: 12_000,
    });
  }
});

await test('unsafe operations have separate conservative domain budgets', () => {
  for (const [operation, scope] of [
    ['storefront.cart.add', 'cart'],
    ['storefront.cart.quantity', 'cart'],
    ['storefront.checkout.start', 'checkout'],
    ['storefront.checkout.order', 'checkout'],
    ['storefront.shipping.select', 'shipping'],
    ['storefront.customer.otp.request', 'customer'],
    ['storefront.search.event', 'search'],
    ['storefront.analytics.events', 'analytics'],
    ['storefront.rum.events', 'rum'],
    ['storefront.errors.events', 'errors'],
    ['storefront.customer-review.submit', 'customer-review'],
  ] as const) {
    assert.deepEqual(publicTrafficRateLimitPolicy('POST', operation), {
      scope: 'public.' + scope + '.write.network',
      maximum: 3_000,
    });
  }
});

await test('one network quota can no longer couple discovery, cart and checkout', () => {
  const discovery = publicTrafficRateLimitPolicy('GET', 'storefront.product');
  const cartRead = publicTrafficRateLimitPolicy('GET', 'storefront.cart.get');
  const cartWrite = publicTrafficRateLimitPolicy('POST', 'storefront.cart.add');
  const checkoutWrite = publicTrafficRateLimitPolicy('POST', 'storefront.checkout.order');
  const customerWrite = publicTrafficRateLimitPolicy('POST', 'storefront.customer.otp.request');
  const independentScopes = [
    discovery.scope,
    cartRead.scope,
    cartWrite.scope,
    checkoutWrite.scope,
    customerWrite.scope,
  ];
  assert.equal(new Set(independentScopes).size, 5);
});

await test('unknown operations and unsafe discovery methods remain conservatively limited', () => {
  for (const [method, operation] of [
    ['POST', 'storefront.product'],
    ['POST', 'storefront.feature-flags.evaluate'],
    ['GET', 'storefront.unrecognized'],
    ['GET', 'admin.identity.session'],
  ] as const) {
    assert.deepEqual(publicTrafficRateLimitPolicy(method, operation), {
      scope: 'public.network',
      maximum: 3_000,
    });
  }
});
