import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  prepareEvidence,
  assertIgnoredOutputDirectory,
  normalizeSourceProductPath,
  writeEvidencePackets,
} from './woocommerce-reconciliation-evidence.mjs';

const hash = 'a'.repeat(64),
  key = 'b'.repeat(64);
const plan = { snapshotKey: key, capturedAt: '2026-10-09T19:03:13.000Z', counts: { orders: 2 } };
function row(id, status, flags = {}) {
  return {
    snapshot_key: key,
    source_order_id: id,
    source_row_sha256: hash,
    source_status: status,
    source_modified_at: '2026-10-09T19:00:00',
    source_paid_at: null,
    total_irr: '100000',
    requires_payment_evidence: Boolean(flags.payment),
    requires_fulfillment_evidence: Boolean(flags.shipping),
    requires_status_approval: Boolean(flags.custom),
    billing: { phone: '09120000000' },
    customer_email: 'secret@example.com',
  };
}
test('evidence exports only source IDs, hashed provenance and blank human verification fields', () => {
  const rows = [
    row(3, 'pws-post', { payment: true, shipping: true, custom: true }),
    row(7, 'completed'),
  ];
  const mappings = [
    {
      snapshot_key: key,
      source_kind: 'simple',
      source_id: 77,
      mapping_state: 'needs_catalog_creation',
      row_sha256: hash,
    },
    {
      snapshot_key: key,
      source_kind: 'variable',
      source_id: 80,
      mapping_state: 'variable_candidate_pending',
      candidate_target_product_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      row_sha256: hash,
    },
    {
      snapshot_key: key,
      source_kind: 'variation',
      source_id: 81,
      source_parent_id: 80,
      mapping_state: 'variation_pending',
      row_sha256: hash,
    },
  ];
  const out = prepareEvidence(
    plan,
    rows,
    mappings,
    new Map([[81, { parentId: 80, attributes: [{ name: 'طعم', option: 'پرتقالی' }] }]]),
    [
      { status: 'pws-post', count: 1 },
      { status: 'completed', count: 1 },
    ],
  );
  assert.deepEqual(out.metadata.flagged, {
    financial: 1,
    shipping: 1,
    customStatuses: 1,
    simpleMissing: 1,
    variableParents: 1,
    variations: 1,
  });
  assert.equal(out.financial[0].pspSettlementEvidenceRef, null);
  assert.equal(out.financial[0].operatorDecision, null);
  assert.equal(out.shipping[0].carrierTrackingRef, null);
  assert.equal(out.limitations.operationalTakeoverAuthorized, false);
  assert.equal(out.catalog.variants[0].exactVariantSignatureApproved, false);
  assert.ok(!JSON.stringify(out).includes('secret@example.com'));
  assert.ok(!JSON.stringify(out).includes('09120000000'));
  assert.equal(out.financial[0].sourceOrderId, 3);
});
test('source order count and duplicate IDs are independently rejected', () => {
  const rows = [row(3, 'completed'), row(3, 'completed')];
  assert.throws(
    () => prepareEvidence(plan, rows, [], new Map(), [{ status: 'completed', count: 2 }]),
    /Duplicate source order ID/,
  );
  assert.throws(
    () => prepareEvidence(plan, [rows[0]], [], new Map(), [{ status: 'completed', count: 2 }]),
    /Incomplete order review source/,
  );
});
test('mismatched source revisions and missing variant axes block export', () => {
  assert.throws(
    () =>
      prepareEvidence(
        plan,
        [row(3, 'completed'), row(7, 'completed')],
        [
          {
            snapshot_key: key,
            source_kind: 'variation',
            source_id: 81,
            source_parent_id: 80,
            mapping_state: 'variation_pending',
            row_sha256: hash,
          },
        ],
        new Map([[81, { parentId: 999, attributes: [{ name: 'وزن', option: '5 گرمی' }] }]]),
        [{ status: 'completed', count: 2 }],
      ),
    /Variation-parent source mismatch/,
  );
});
test('export destination is constrained to an ignored local subtree', () => {
  const repo = join(tmpdir(), 'daro-example-repo');
  assert.equal(
    assertIgnoredOutputDirectory(join(repo, '.local', 'evidence'), repo),
    join(repo, '.local', 'evidence'),
  );
  assert.throws(
    () => assertIgnoredOutputDirectory(join(repo, 'docs', 'evidence'), repo),
    /ignored \.local/,
  );
  assert.throws(
    () => assertIgnoredOutputDirectory(join(repo, '.local', '..', 'docs', 'wrong'), repo),
    /ignored \.local/,
  );
});

test('catalog permalink provenance retains only a same-origin pathname, no query credentials', () => {
  assert.equal(
    normalizeSourceProductPath('https://daromarket.com/product/test/?token=untrusted'),
    '/product/test/',
  );
  assert.equal(normalizeSourceProductPath(''), null);
  assert.throws(() => normalizeSourceProductPath('https://other-domain.example/p/a'), /Untrusted/);
  assert.throws(() => normalizeSourceProductPath('http://daromarket.com/product/a'), /Untrusted/);
});
test('operator review packets fail closed when output directory has existing files', async () => {
  const { mkdtemp, writeFile, readFile, rm, realpath } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const { mkdir } = await import('node:fs/promises');
  // The portable CI gate mounts the repository .local read-only, so exercise the
  // same ignored-.local constraint against a disposable repository root.
  const base = await realpath(await mkdtemp(join(tmpdir(), 'daro-packets-')));
  const local = join(base, '.local', 'reviews');
  await mkdir(local, { recursive: true });
  await writeFile(join(local, 'overview.json'), 'user-reviewed data must stay');
  const report = {
    schemaVersion: 1,
    mode: 'operator_review_evidence_only',
    sourceSnapshotKey: key,
    sourceCapturedAt: plan.capturedAt,
    metadata: { flagged: {} },
    limitations: {},
    financial: [],
    shipping: [],
    customStatuses: [],
    catalog: { simpleMissing: [], variableParents: [], variants: [] },
  };
  try {
    await assert.rejects(writeEvidencePackets(report, local, base), /Evidence file already exists/);
    assert.equal(
      await readFile(join(local, 'overview.json'), 'utf8'),
      'user-reviewed data must stay',
    );
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});
