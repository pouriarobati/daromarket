import assert from 'node:assert/strict';
import test from 'node:test';
import { minimumShortfallIrr } from '../../modules/cart/policy.js';
import { document } from '@daromarket/api-contracts';

await test('checkout minimum is disabled at zero', () => {
  assert.equal(minimumShortfallIrr('0', '0'), '0');
  assert.equal(minimumShortfallIrr('900000', '0'), '0');
});

await test('checkout minimum enforces discounted merchandise subtotal excluding shipping', () => {
  assert.equal(minimumShortfallIrr('1000000', '2000000'), '1000000');
  assert.equal(minimumShortfallIrr('2000000', '2000000'), '0');
  assert.equal(minimumShortfallIrr('3000000', '2000000'), '0');
});

await test('minimum policy endpoints have distinct read and write capabilities with optimistic locking', () => {
  const path = document.paths['/api/v1/admin/checkout-policy'];
  assert.deepEqual(path.get['x-capabilities'], ['pricing.read']);
  assert.deepEqual(path.put['x-capabilities'], ['pricing.change']);
  assert.equal(path.put['x-if-match'], true);
});
