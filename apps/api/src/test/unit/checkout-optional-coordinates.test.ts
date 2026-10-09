import assert from 'node:assert/strict';
import test from 'node:test';
import { document } from '@daromarket/api-contracts';

await test('Checkout accepts legacy clients without coordinates while allowing nullable GPS pairs', () => {
  const schema = document.components.schemas.CheckoutStartWrite;
  const required = new Set<string>(schema.required);
  assert.equal(required.has('latitude'), false);
  assert.equal(required.has('longitude'), false);
  assert.equal(required.has('provinceId'), true);
  assert.equal(required.has('cityId'), true);
  assert.equal(required.has('postalCode'), true);
  assert.equal('latitude' in schema.properties, true);
  assert.equal('longitude' in schema.properties, true);
});
