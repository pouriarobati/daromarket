import test from 'node:test';
import assert from 'node:assert/strict';
import { document } from '@daromarket/api-contracts';
import { permissions } from '../../modules/identity/permissions.js';

type CapabilitySchema = {
  properties?: {
    capabilities?: {
      maxItems?: number;
    };
  };
};

await test('Admin capability response/write contracts cover the current permission catalog', () => {
  const schemas = document.components.schemas as Record<string, CapabilitySchema>;
  for (const name of [
    'SessionView',
    'StaffAccessView',
    'AdminRoleView',
    'AdminRoleCreate',
    'AdminRoleWrite',
  ]) {
    const maxItems = schemas[name]?.properties?.capabilities?.maxItems;
    if (typeof maxItems !== 'number') {
      assert.fail(name + ' must keep a bounded capabilities array');
    }
    assert.ok(
      maxItems >= permissions.length,
      name +
        ' capabilities.maxItems=' +
        maxItems +
        ' is below the permission catalog size=' +
        permissions.length,
    );
  }
});
