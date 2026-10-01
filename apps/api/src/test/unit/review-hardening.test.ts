import test from 'node:test';
import assert from 'node:assert/strict';
import { boundedWithSelection } from '../../workflows/discovery-bounds.js';
import { commerceStage } from '../../http/commerce-observation.js';

await test('large facets preserve selected zero-result entries and expose truncation', () => {
  const values = Array.from({ length: 101 }, (_, id) => ({ id, count: id === 100 ? 0 : 5 }));
  const result = boundedWithSelection(values, values[100]);
  assert.equal(result.values.length, 100);
  assert.equal(result.values[99], values[100]);
  assert.equal(result.truncated, true);
  assert.equal(boundedWithSelection(values.slice(0, 100), undefined).truncated, false);
  assert.equal(values.length, 101);
});
await test('commerce metrics cannot use identifiers or arbitrary routes as labels', () => {
  assert.equal(commerceStage('/api/v1/storefront/checkout/:id/order', 'POST'), 'order_create');
  assert.equal(commerceStage('/api/v1/storefront/checkout/private-order/order', 'POST'), null);
  assert.equal(
    commerceStage('/api/v1/storefront/auth/otp/request?mobile=09121234567', 'POST'),
    null,
  );
  assert.equal(commerceStage('/api/v1/admin/products', 'POST'), null);
});
