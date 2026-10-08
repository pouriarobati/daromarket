import test from 'node:test';
import assert from 'node:assert/strict';
import { document } from '@daromarket/api-contracts';

await test('shipping provider services expose read and bounded status mutation contracts', () => {
  const collection = document.paths['/api/v1/admin/shipping/services'];
  const item = document.paths['/api/v1/admin/shipping/services/{id}'];
  const collectionMethods = collection as unknown as Record<string, unknown>;
  const itemMethods = item as unknown as Record<string, unknown>;

  assert.equal(collection.get.operationId, 'admin.shipping.provider-service.list');
  assert.deepEqual(collection.get['x-capabilities'], ['order.read']);
  assert.equal(collectionMethods['post'], undefined);
  assert.equal(collectionMethods['patch'], undefined);

  assert.equal(item.patch.operationId, 'admin.shipping.provider-service.status');
  assert.deepEqual(item.patch['x-capabilities'], ['order.transition']);
  assert.equal(itemMethods['get'], undefined);
  assert.equal(itemMethods['post'], undefined);

  const schema = document.components.schemas.ShippingProviderServiceView;
  assert.deepEqual(schema.properties.status.enum, ['active', 'inactive']);
  assert.equal(schema.properties.providerCode.pattern, '^[a-z0-9][a-z0-9_-]{1,63}$');
  assert.equal(schema.properties.serviceCode.pattern, '^[a-z0-9][a-z0-9_-]{1,63}$');
});

await test('shipping service status write cannot mutate presentation or provider identity', () => {
  const schema = document.components.schemas.ShippingProviderServiceStatusWrite;
  assert.deepEqual(schema.required, ['status']);
  assert.deepEqual(Object.keys(schema.properties), ['status']);
  assert.equal(schema.additionalProperties, false);
});
