import assert from 'node:assert/strict';
import test from 'node:test';
import { moneyIrtToIrr, classifyOrder } from './woocommerce-rehearsal.mjs';
import { candidateForSource } from './woocommerce-crosswalk-rehearsal.mjs';

test('IRT to IRR uses exact integer conversion, rejects fractional IRR and invalid values', () => {
  assert.equal(moneyIrtToIrr('1000'), '10000');
  assert.equal(moneyIrtToIrr('0.1'), '1');
  assert.equal(moneyIrtToIrr('4321.50'), '43215');
  assert.equal(moneyIrtToIrr('999999999999999999999'), '9999999999999999999990');
  for (const v of ['0.01', '2.123', '-10', 'foo', '1e3', undefined])
    assert.throws(() => moneyIrtToIrr(v));
});

test('custom statuses, contradictory payments and handover cases fail closed', () => {
  assert.deepEqual(classifyOrder({ status: 'pws-shipping', date_paid: '2026-01-01' }), {
    needsStatusApproval: true,
    needsPaymentReconciliation: false,
    needsHandoverReview: true,
    operationalApplyAllowed: false,
  });
  assert.equal(
    classifyOrder({ status: 'failed', date_paid: '2026-01-01' }).needsPaymentReconciliation,
    true,
  );
  assert.equal(
    classifyOrder({ status: 'cancelled', date_paid_gmt: '2026-01-01' }).needsPaymentReconciliation,
    true,
  );
  assert.equal(classifyOrder({ status: 'pws-deleted' }).needsPaymentReconciliation, true);
  assert.equal(classifyOrder({ status: 'pws-returned' }).needsPaymentReconciliation, true);
  assert.equal(classifyOrder({ status: 'new-plugin-status' }).needsStatusApproval, true);
  assert.equal(classifyOrder({ status: 'completed' }).operationalApplyAllowed, false);
});

test('stable legacy SKU mapping is ID-based; never approves title-only variable parents', () => {
  const stable = new Map([[24, { product_id: 'product-uuid', sku_id: 'sku-uuid' }]]);
  const candidates = new Map([
    [
      3,
      {
        candidateCount: 1,
        approvedMapping: false,
        candidates: [{ targetProductId: 'candidate-uuid' }],
      },
    ],
  ]);
  assert.deepEqual(
    candidateForSource(
      { source_id: 24, type: 'simple', resource_kind: 'products' },
      stable,
      candidates,
    ),
    {
      sourceKind: 'simple',
      sourceId: 24,
      parentId: null,
      targetProductId: 'product-uuid',
      targetSkuId: 'sku-uuid',
      candidateId: null,
      state: 'proven_legacy_sku',
      approved: true,
    },
  );
  assert.equal(
    candidateForSource(
      { source_id: 25, type: 'simple', resource_kind: 'products' },
      stable,
      candidates,
    ).state,
    'needs_catalog_creation',
  );
  const variable = candidateForSource(
    { source_id: 3, type: 'variable', resource_kind: 'products' },
    stable,
    candidates,
  );
  assert.equal(variable.state, 'variable_candidate_pending');
  assert.equal(variable.approved, false);
  assert.equal(variable.targetProductId, null);
  assert.equal(variable.candidateId, 'candidate-uuid');
  const child = candidateForSource(
    { source_id: 99, source_parent_id: 3, resource_kind: 'variations' },
    stable,
    candidates,
  );
  assert.equal(child.state, 'variation_pending');
  assert.equal(child.parentId, 3);
  assert.equal(child.approved, false);
  assert.throws(
    () =>
      candidateForSource(
        { source_id: 77, type: 'variable', resource_kind: 'products' },
        stable,
        candidates,
      ),
    /candidate evidence/,
  );
});
