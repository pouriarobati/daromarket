import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkedShippingWeight,
  matchesExportedSku,
} from '../../modules/catalog/shipping-weights.js';

void test('accepts only positive shipping weights with a verifiable evidence source', () => {
  assert.equal(checkedShippingWeight('350', 'warehouse-measurement:2026-10-16'), '350');
  assert.equal(checkedShippingWeight('350.125', 'warehouse-measurement:2026-10-16'), '350.125');
  for (const weight of ['', '0', '0.5', '-1', '30001', '50.00001', '50 grams', '12,5', '1e3']) {
    assert.throws(() => checkedShippingWeight(weight, 'warehouse-measurement:2026-10-16'));
  }
  for (const evidence of ['', 'unknown', '   ']) {
    assert.throws(() => checkedShippingWeight('120', evidence));
  }
});

void test('bulk CSV identity checks require exact SKU code and corresponding product title', () => {
  assert.equal(matchesExportedSku('DM-1', 'کرم آبرسان', 'DM-1', 'کرم آبرسان'), true);
  assert.equal(matchesExportedSku('DM-1', 'کرم آبرسان', 'DM-2', 'کرم آبرسان'), false);
  assert.equal(matchesExportedSku('DM-1', 'کرم آبرسان', 'DM-1', 'کرم ضد آفتاب'), false);
});

void test('weight-input validator rejects fake locale and numeric expressions', () => {
  assert.throws(() => checkedShippingWeight('۱۲۰', 'warehouse-measurement:2026-10-16'));
  assert.throws(() => checkedShippingWeight('100.0010', 'warehouse-measurement:2026-10-16'));
  assert.throws(() => checkedShippingWeight('10+20', 'warehouse-measurement:2026-10-16'));
});
