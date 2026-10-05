import test from 'node:test';
import assert from 'node:assert/strict';
import { document } from '@daromarket/api-contracts';
import { seoHealthIssues } from '../../modules/seo/health.js';

type Row = Parameters<typeof seoHealthIssues>[0];

function row(overrides: Partial<Row> = {}): Row {
  return {
    route_id: '00000000-0000-4000-8000-000000000001',
    path: '/product/example/',
    kind: 'product',
    owner_id: '00000000-0000-4000-8000-000000000002',
    target_route_id: null,
    status: 'active',
    indexable: true,
    owner_active: true,
    target_kind: null,
    target_status: null,
    updated_at: new Date('2026-10-05T00:00:00.000Z'),
    missing_metadata: false,
    missing_title: false,
    missing_description: false,
    indexability_visibility_mismatch: false,
    orphan_owner_route: false,
    redirect_chain: false,
    redirect_target_inactive: false,
    sitemap_excluded_indexable: false,
    migration_path_mismatch: false,
    ...overrides,
  };
}

await test('SEO health classifier returns no issue for a healthy active route', () => {
  assert.deepEqual(seoHealthIssues(row()), []);
});

await test('SEO health classifier preserves all authoritative issue flags', () => {
  assert.deepEqual(
    seoHealthIssues(
      row({
        owner_active: false,
        indexability_visibility_mismatch: true,
        orphan_owner_route: true,
        sitemap_excluded_indexable: true,
      }),
    ),
    ['indexability_visibility_mismatch', 'orphan_owner_route', 'sitemap_excluded_indexable'],
  );
});

await test('SEO health classifier reports redirect and migration anomalies independently', () => {
  assert.deepEqual(
    seoHealthIssues(
      row({
        kind: 'redirect',
        owner_id: null,
        target_route_id: '00000000-0000-4000-8000-000000000003',
        owner_active: null,
        target_kind: 'redirect',
        target_status: 'retired',
        redirect_chain: true,
        redirect_target_inactive: true,
        migration_path_mismatch: true,
      }),
    ),
    ['redirect_chain', 'redirect_target_inactive', 'migration_path_mismatch'],
  );
});

await test('SEO health endpoint is read-only and capability-gated', () => {
  const path = document.paths['/api/v1/admin/seo/health'] as unknown as Record<string, unknown>;
  const operation = path['get'] as
    { operationId?: string; 'x-capabilities'?: readonly string[] } | undefined;
  assert.ok(operation);
  assert.equal(operation.operationId, 'admin.seo.health');
  assert.deepEqual(operation['x-capabilities'], ['seo.read']);
  assert.equal(path['post'], undefined);
  assert.equal(path['patch'], undefined);
  assert.equal(path['delete'], undefined);
});

await test('SEO health contract exposes only bounded operational issue codes', () => {
  assert.deepEqual(document.components.schemas.SeoHealthIssue.enum, [
    'missing_metadata',
    'missing_title',
    'missing_description',
    'indexability_visibility_mismatch',
    'orphan_owner_route',
    'redirect_chain',
    'redirect_target_inactive',
    'sitemap_excluded_indexable',
    'migration_path_mismatch',
  ]);
  const item = document.components.schemas.SeoHealthItem;
  assert.equal(item.properties.issues.minItems, 1);
  assert.equal(item.properties.issues.maxItems, 9);
});
