import test from 'node:test';
import assert from 'node:assert/strict';
import { allCutoverBlockersCleared, reviewReadiness } from './woocommerce-cutover-readiness.mjs';

const plan = { snapshotKey: 'a'.repeat(64), counts: { orders: 9253 } };

test('cutover gate requires zero numeric blockers AND explicit true evidence flags', () => {
  const clear = {
    missingCatalogMappings: 0,
    unapprovedLegacyStatuses: 0,
    financialRecordsWithoutExternalEvidence: 0,
    shippingHandoverWithoutCarrierEvidence: 0,
    sourceFreezeEvidencePresent: true,
    finalDeltaApproved: true,
    verifiedPspSettlementAndRefunds: true,
    verifiedShippingTracking: true,
    runtimeImporterE2eComplete: true,
    operationsSignoff: true,
  };
  assert.equal(allCutoverBlockersCleared(clear), true);
  for (const key of Object.keys(clear)) {
    assert.equal(
      allCutoverBlockersCleared({ ...clear, [key]: typeof clear[key] === 'number' ? 1 : false }),
      false,
      key + ' must block cutover',
    );
    assert.equal(allCutoverBlockersCleared({ ...clear, [key]: undefined }), false);
  }
  assert.equal(allCutoverBlockersCleared({ ...clear, missingCatalogMappings: '0' }), false);
});
test('cutover gate refuses a production database before any reading of PII', async () => {
  const seen = [];
  const client = {
    async query(q) {
      seen.push(q);
      return { rows: [{ db: 'daromarket' }] };
    },
  };
  await assert.rejects(reviewReadiness(client, plan), /staging\/test/);
  assert.equal(seen.length, 1);
});
test('cutover gate blocks unreconciled PSP, carriers, catalog and source freeze without leaking PII', async () => {
  const seen = [];
  const client = {
    async query(q) {
      seen.push(q);
      if (q.startsWith('SELECT current_database'))
        return { rows: [{ db: 'daromarket_migration_staging' }] };
      if (q.includes('FROM legacy_woo.snapshot'))
        return { rows: [{ load_state: 'complete', expected_counts: { orders: 9253 } }] };
      if (q.includes('FROM legacy_woo.handover_revision_history')) return { rows: [{ n: 9253 }] };
      if (q.includes("WHERE reviewed_state<>'pending'")) return { rows: [{ n: 0 }] };
      if (q.includes('FROM legacy_woo.handover_queue WHERE snapshot_key'))
        return {
          rows: [
            {
              total: 9253,
              custom_status_count: 507,
              financial_review_count: 326,
              fulfillment_review_count: 427,
              guest_count: 7966,
            },
          ],
        };
      if (q.includes('FROM woo_legacy_stage.catalog_crosswalk_rehearsal'))
        return {
          rows: [
            { mapping_state: 'proven_legacy_sku', n: 1745 },
            { mapping_state: 'needs_catalog_creation', n: 12 },
            { mapping_state: 'variable_candidate_pending', n: 8 },
            { mapping_state: 'variation_pending', n: 20 },
          ],
        };
      throw new Error('Unexpected query');
    },
  };
  const result = await reviewReadiness(client, plan);
  assert.equal(result.productionCutoverReady, false);
  assert.equal(result.blockers.missingCatalogMappings, 40);
  assert.equal(result.blockers.financialRecordsWithoutExternalEvidence, 326);
  assert.equal(result.blockers.shippingHandoverWithoutCarrierEvidence, 427);
  assert.equal(result.blockers.sourceFreezeEvidencePresent, false);
  assert.equal(result.blockers.verifiedPspSettlementAndRefunds, false);
  assert.ok(!JSON.stringify(result).includes('0912'));
  assert.ok(!seen.some((s) => /\b(INSERT|UPDATE|DELETE|ALTER|DROP)\b/i.test(s)));
});
test('preflight fails closed if snapshot history is incomplete or if live takeover is asserted', async () => {
  for (const unsafe of ['history', 'ownership']) {
    const client = {
      async query(q) {
        if (q.startsWith('SELECT current_database'))
          return { rows: [{ db: 'daromarket_migration_staging' }] };
        if (q.includes('FROM legacy_woo.snapshot'))
          return { rows: [{ load_state: 'complete', expected_counts: { orders: 9253 } }] };
        if (q.includes('FROM legacy_woo.handover_revision_history'))
          return { rows: [{ n: unsafe === 'history' ? 9252 : 9253 }] };
        if (q.includes("WHERE reviewed_state<>'pending'"))
          return { rows: [{ n: unsafe === 'ownership' ? 1 : 0 }] };
        throw new Error('Unexpected query');
      },
    };
    await assert.rejects(reviewReadiness(client, plan), /history mismatch|operational ownership/);
  }
});
