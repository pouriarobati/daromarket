import test from 'node:test';
import assert from 'node:assert/strict';
import { document } from '@daromarket/api-contracts';
import { permissions } from '../../modules/identity/permissions.js';

await test('Admin access-control contract exposes bounded staff and role operations', () => {
  const expected = new Map([
    ['GET /api/v1/admin/staff', ['staff.read']],
    ['GET /api/v1/admin/staff/{id}', ['staff.read']],
    ['PATCH /api/v1/admin/staff/{id}', ['staff.manage']],
    ['PUT /api/v1/admin/staff/{id}/roles', ['staff.roles.assign']],
    ['POST /api/v1/admin/staff/{id}/disable', ['staff.manage']],
    ['GET /api/v1/admin/roles', ['role.read']],
    ['POST /api/v1/admin/roles', ['role.manage']],
    ['GET /api/v1/admin/roles/{id}', ['role.read']],
    ['PUT /api/v1/admin/roles/{id}', ['role.manage']],
    ['POST /api/v1/admin/roles/{id}/retire', ['role.manage']],
    ['GET /api/v1/admin/permissions', ['role.read']],
  ]);
  const paths = document.paths as unknown as Record<
    string,
    Record<string, { operationId?: string; 'x-capabilities'?: readonly string[] }>
  >;
  for (const [key, capabilities] of expected) {
    const [method, path] = key.split(' ');
    const operation = paths[path!]?.[method!.toLowerCase()];
    assert.ok(operation, key);
    assert.deepEqual(operation['x-capabilities'], capabilities, key);
  }
});

await test('Access-control executable capability catalog contains no implicit wildcard', () => {
  for (const capability of [
    'staff.read',
    'staff.manage',
    'staff.roles.assign',
    'role.read',
    'role.manage',
  ])
    assert.ok(permissions.includes(capability as (typeof permissions)[number]));
  assert.equal(
    permissions.some((capability) => capability.includes('*')),
    false,
  );
});
