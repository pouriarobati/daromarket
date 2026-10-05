import test from 'node:test';
import assert from 'node:assert/strict';
import { document } from '@daromarket/api-contracts';

await test('catalog data-quality endpoint is read-only and capability-gated', () => {
  const path = document.paths['/api/v1/admin/catalog/quality'] as unknown as Record<
    string,
    unknown
  >;
  const operation = path['get'] as
    { operationId?: string; 'x-capabilities'?: readonly string[] } | undefined;
  assert.ok(operation);
  assert.equal(operation.operationId, 'admin.catalog.quality');
  assert.deepEqual(operation['x-capabilities'], ['catalog.product.read']);
  assert.equal(path['post'], undefined);
  assert.equal(path['patch'], undefined);
  assert.equal(path['delete'], undefined);
});

await test('catalog data-quality schema exposes only bounded operational issue codes', () => {
  const schema = document.components.schemas.CatalogQualityItem;
  const issueSchema = schema.properties.issues.items;
  assert.deepEqual(issueSchema.enum, [
    'missing_brand',
    'missing_category',
    'missing_description',
    'missing_primary_media',
    'primary_media_not_ready',
    'missing_enabled_sku',
    'missing_current_price',
    'missing_inventory_account',
    'missing_seo_route',
    'legacy_review_identity_conflict',
    'legacy_sales_identity_conflict',
  ]);
  assert.equal('email' in schema.properties, false);
  assert.equal('reviewText' in schema.properties, false);
  assert.equal('sourceProductId' in schema.properties, false);
  assert.equal(schema.properties.qualityScore.minimum, 0);
  assert.equal(schema.properties.qualityScore.maximum, 100);
  assert.deepEqual(schema.properties.scoreVersion.enum, ['product-readiness-v1']);
  assert.equal(schema.properties.scoreChecks.minItems, 8);
  assert.equal(schema.properties.scoreChecks.maxItems, 8);
});
