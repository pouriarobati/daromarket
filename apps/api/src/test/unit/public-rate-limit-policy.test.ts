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

await test('unsafe methods and sensitive or unknown endpoints retain original public guard', () => {
  for (const [method, operation] of [
    ['POST', 'storefront.product'],
    ['POST', 'storefront.feature-flags.evaluate'],
    ['GET', 'storefront.cart.get'],
    ['POST', 'storefront.cart.add'],
    ['GET', 'storefront.checkout.get'],
    ['POST', 'storefront.checkout.order'],
    ['POST', 'storefront.customer.otp.request'],
    ['GET', 'storefront.customer.session'],
    ['POST', 'storefront.errors.events'],
    ['GET', 'storefront.unrecognized'],
  ] as const) {
    assert.deepEqual(publicTrafficRateLimitPolicy(method, operation), {
      scope: 'public.network',
      maximum: 3_000,
    });
  }
});
