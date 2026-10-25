import assert from 'node:assert/strict';
import test from 'node:test';
import { categoryPatchRequiresProductRefresh } from '../../modules/taxonomy/application.js';

void test('category image-only updates do not schedule broad product projection refresh', () => {
  assert.equal(categoryPatchRequiresProductRefresh({ mediaAssetId: null }), false);
  assert.equal(
    categoryPatchRequiresProductRefresh({
      mediaAssetId: '98c03c63-d4b8-42e7-a21e-c3c262d47b91',
    }),
    false,
  );
  assert.equal(categoryPatchRequiresProductRefresh({ name: 'نام جدید' }), true);
  assert.equal(
    categoryPatchRequiresProductRefresh({
      name: 'نام جدید',
      mediaAssetId: '98c03c63-d4b8-42e7-a21e-c3c262d47b91',
    }),
    true,
  );
  assert.equal(categoryPatchRequiresProductRefresh({ saleChannelPolicy: 'inherit' }), true);
});
