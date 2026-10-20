import test from 'node:test';
import assert from 'node:assert/strict';
import { document } from '@daromarket/api-contracts';
import {
  deterministicRolloutBucket,
  ensureFeatureSubject,
} from '../../modules/feature-flags/application.js';
import { permissions } from '../../modules/identity/permissions.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

await test('feature flag bucketing is deterministic and bounded', () => {
  const key = Buffer.from('11'.repeat(32), 'hex');
  const subject = '55555555-5555-4555-8555-555555555555';
  const first = deterministicRolloutBucket(key, 'checkout.new', '1', 'anonymous', subject);
  const second = deterministicRolloutBucket(key, 'checkout.new', '1', 'anonymous', subject);
  assert.equal(first, second);
  assert.equal(first, 8645);
  assert.equal(
    deterministicRolloutBucket(key, 'checkout.new', '27', 'anonymous', subject),
    first,
    'metadata updates must not reshuffle an anonymous rollout cohort',
  );
  assert.equal(
    deterministicRolloutBucket(key, 'checkout.new', '3', 'customer', subject),
    deterministicRolloutBucket(key, 'checkout.new', '1', 'customer', subject),
    'authenticated cohort assignment must remain stable too',
  );
  assert.ok(first >= 0 && first < 10_000);
});

await test('feature subject cookies are server-owned, stable and secure on HTTPS', () => {
  const created = ensureFeatureSubject('', 'http://localhost:3000');
  assert.match(created.sessionId, uuid);
  assert.match(created.anonymousId, uuid);
  assert.equal(created.cookies.length, 2);
  assert.match(created.cookies[0]!, /^daro_ff_session=/);
  assert.doesNotMatch(created.cookies[0]!, /Max-Age=/);
  assert.match(created.cookies[1]!, /^daro_ff_anon=/);
  assert.match(created.cookies[1]!, /Max-Age=/);

  const existing = ensureFeatureSubject(
    'daro_ff_session=' + created.sessionId + '; daro_ff_anon=' + created.anonymousId,
    'http://localhost:3000',
  );
  assert.equal(existing.sessionId, created.sessionId);
  assert.equal(existing.anonymousId, created.anonymousId);
  assert.deepEqual(existing.cookies, []);

  const secure = ensureFeatureSubject('', 'https://daromarket.example');
  assert.match(secure.cookies[0]!, /^__Host-daromarket_ff_session=/);
  assert.match(secure.cookies[0]!, /; Secure$/);
  assert.match(secure.cookies[1]!, /^__Host-daromarket_ff_anon=/);
  assert.match(secure.cookies[1]!, /; Secure$/);
});

await test('feature flag API contracts enforce staff capabilities and keep public subject IDs server-side', () => {
  const paths = document.paths as unknown as Record<
    string,
    Record<
      string,
      {
        operationId?: string;
        'x-capabilities'?: readonly string[];
        parameters?: readonly { name?: string; in?: string }[];
      }
    >
  >;
  assert.deepEqual(paths['/api/v1/admin/feature-flags']?.get?.['x-capabilities'], [
    'feature_flag.read',
  ]);
  assert.deepEqual(paths['/api/v1/admin/feature-flags']?.post?.['x-capabilities'], [
    'feature_flag.manage',
  ]);
  assert.deepEqual(paths['/api/v1/admin/feature-flags/{id}']?.put?.['x-capabilities'], [
    'feature_flag.manage',
  ]);
  assert.ok(permissions.includes('feature_flag.read'));
  assert.ok(permissions.includes('feature_flag.manage'));

  const publicParameters =
    paths['/api/v1/storefront/feature-flags']?.get?.parameters?.map((value) => value.name) ?? [];
  assert.deepEqual(publicParameters, ['keys', 'surface', 'path', 'override']);
  assert.equal(publicParameters.includes('customerId'), false);
  assert.equal(publicParameters.includes('sessionId'), false);
  assert.equal(publicParameters.includes('anonymousId'), false);
});

await test('operational kill switch contract is fixed to approved nonessential capabilities', () => {
  const path = document.paths[
    '/api/v1/admin/feature-flags/kill-switches/{id}'
  ] as unknown as Record<string, unknown>;
  const operation = path['put'] as
    | {
        operationId?: string;
        'x-capabilities'?: readonly string[];
        'x-if-match'?: boolean;
        parameters?: readonly { name?: string; schema?: { enum?: readonly string[] } }[];
      }
    | undefined;
  assert.ok(operation);
  assert.equal(operation.operationId, 'admin.feature-flag.kill-switch');
  assert.deepEqual(operation['x-capabilities'], ['feature_flag.manage']);
  assert.equal(operation['x-if-match'], true);
  assert.deepEqual(operation.parameters?.[0]?.schema?.enum, [
    'ops.kill.storefront.recommendations',
    'ops.kill.storefront.search_autocomplete',
    'ops.kill.storefront.cart_quantity_controls',
  ]);
  assert.equal(path['post'], undefined);
  assert.equal(path['delete'], undefined);
});
