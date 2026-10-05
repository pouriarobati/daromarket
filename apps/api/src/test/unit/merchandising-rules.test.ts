import assert from 'node:assert/strict';
import test from 'node:test';
import { document } from '@daromarket/api-contracts';
import { permissions } from '../../modules/identity/permissions.js';

await test('merchandising rules contracts are separately capability-gated', () => {
  const paths = document.paths as unknown as Record<
    string,
    Record<string, { operationId?: string; 'x-capabilities'?: readonly string[] }>
  >;

  assert.deepEqual(paths['/api/v1/admin/merchandising-rules/{id}']?.get?.['x-capabilities'], [
    'merchandising.rules.read',
  ]);
  assert.deepEqual(paths['/api/v1/admin/merchandising-rules']?.post?.['x-capabilities'], [
    'merchandising.rules.manage',
  ]);
  assert.deepEqual(
    paths['/api/v1/admin/merchandising-rule-revisions/{id}/activate']?.post?.['x-capabilities'],
    ['merchandising.rules.manage'],
  );
  assert.ok(permissions.includes('merchandising.rules.read'));
  assert.ok(permissions.includes('merchandising.rules.manage'));
});

await test('merchandising rule contract preserves explicit precedence and no ranking score blending', () => {
  const status = document.components.schemas.MerchandisingRuleStatus;
  const create = document.components.schemas.MerchandisingRuleCreate;
  const entry = document.components.schemas.MerchandisingRuleEntryInput;

  assert.ok(status.required.includes('precedence'));
  assert.deepEqual(create.required, ['scopeType', 'scopeId', 'entries', 'reason']);
  assert.deepEqual(entry.required, ['productId', 'action', 'position', 'priority']);
  assert.equal('score' in entry.properties, false);
  assert.equal('rankingWeight' in entry.properties, false);
});
