import test from 'node:test';
import assert from 'node:assert/strict';
import { document } from '@daromarket/api-contracts';

await test('experiment analytics contract requires a predeclared bounded experiment contract', () => {
  assert.deepEqual(document.components.schemas.FeatureFlagExperimentOutcome.enum, [
    'add_to_cart',
    'checkout_start',
    'order_created',
    'paid',
  ]);
  const create = document.components.schemas.FeatureFlagExperimentCreate;
  assert.equal(create.properties.hypothesis.maxLength, 1000);
  assert.equal(create.properties.attributionHours.minimum, 1);
  assert.equal(create.properties.attributionHours.maximum, 720);
});

await test('experiment lifecycle operations are capability gated and version protected', () => {
  const createPath = document.paths['/api/v1/admin/feature-flags/{id}/experiment'];
  assert.equal(createPath?.get?.operationId, 'admin.feature-flag.experiment.get');
  assert.deepEqual(createPath?.get?.['x-capabilities'], ['feature_flag.read']);
  assert.equal(createPath?.post?.operationId, 'admin.feature-flag.experiment.create');
  assert.deepEqual(createPath?.post?.['x-capabilities'], ['feature_flag.manage']);
  assert.equal(createPath?.post?.['x-if-match'], true);

  const activate = document.paths['/api/v1/admin/feature-flags/{id}/experiment/activate']?.post;
  const close = document.paths['/api/v1/admin/feature-flags/{id}/experiment/close']?.post;
  assert.equal(activate?.['x-if-match'], true);
  assert.equal(close?.['x-if-match'], true);
});

await test('experiment report explicitly supports non-reportable states', () => {
  assert.deepEqual(document.components.schemas.FeatureFlagExperimentReportReason.enum, [
    'ok',
    'contract_not_active',
    'assignment_version_changed',
    'missing_denominator',
  ]);
  const uplift =
    document.components.schemas.FeatureFlagExperimentReport.properties.relativeUpliftPct;
  assert.ok(uplift.anyOf.some((item) => item.type === 'null'));
});
