import test from 'node:test';
import assert from 'node:assert/strict';
import { document } from '@daromarket/api-contracts';
import { permissions } from '../../modules/identity/permissions.js';

await test('category ranking contracts are capability-gated and trace the active revision', () => {
  const paths = document.paths as unknown as Record<
    string,
    Record<string, { operationId?: string; 'x-capabilities'?: readonly string[] }>
  >;
  assert.deepEqual(paths['/api/v1/admin/categories/{id}/ranking']?.get?.['x-capabilities'], [
    'catalog.ranking.read',
  ]);
  assert.deepEqual(paths['/api/v1/admin/categories/{id}/ranking']?.post?.['x-capabilities'], [
    'catalog.ranking.manage',
  ]);
  assert.deepEqual(
    paths['/api/v1/admin/category-rankings/{id}/activate']?.post?.['x-capabilities'],
    ['catalog.ranking.manage'],
  );
  assert.ok(permissions.includes('catalog.ranking.read'));
  assert.ok(permissions.includes('catalog.ranking.manage'));

  const categoryPage = document.components.schemas.CategoryPage;
  assert.ok('rankingVersion' in categoryPage.properties);
  assert.ok(categoryPage.required.includes('rankingVersion'));
});

await test('ranking score input carries only formula output, never invented weights', () => {
  const schema = document.components.schemas.CategoryRankingCreate;
  assert.deepEqual(schema.required, ['formulaVersion', 'sourceSnapshotAt', 'scores', 'reason']);
  assert.equal('weights' in schema.properties, false);
  assert.equal('formula' in schema.properties, false);
});
