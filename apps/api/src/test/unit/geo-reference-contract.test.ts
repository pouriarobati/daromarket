import test from 'node:test';
import assert from 'node:assert/strict';
import { document } from '@daromarket/api-contracts';

await test('geo reference API is read-only and address writes require canonical IDs', () => {
  const provinces = document.paths['/api/v1/storefront/geo/provinces'];
  const cities = document.paths['/api/v1/storefront/geo/provinces/{provinceId}/cities'];
  assert.equal(provinces.get.operationId, 'storefront.geo.provinces');
  assert.equal(cities.get.operationId, 'storefront.geo.cities');
  assert.equal((provinces as Record<string, unknown>).post, undefined);
  assert.equal((cities as Record<string, unknown>).post, undefined);

  for (const schema of [
    document.components.schemas.CheckoutStartWrite,
    document.components.schemas.CustomerAddressWrite,
  ]) {
    assert.equal(schema.required.includes('provinceId'), true);
    assert.equal(schema.required.includes('cityId'), true);
    assert.equal('province' in schema.properties, false);
    assert.equal('city' in schema.properties, false);
  }
});
