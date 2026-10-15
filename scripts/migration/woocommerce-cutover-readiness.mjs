import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildStagingPlan, assertStagingTarget } from './woocommerce-stage-import.mjs';
import { parseStagingUrl } from './woocommerce-archive-apply.mjs';

function arg(name) {
  const i = process.argv.indexOf(name);
  return i < 0 ? undefined : process.argv[i + 1];
}
const counterGates = [
  'missingCatalogMappings',
  'unapprovedLegacyStatuses',
  'financialRecordsWithoutExternalEvidence',
  'shippingHandoverWithoutCarrierEvidence',
];
const evidenceGates = [
  'sourceFreezeEvidencePresent',
  'finalDeltaApproved',
  'verifiedPspSettlementAndRefunds',
  'verifiedShippingTracking',
  'runtimeImporterE2eComplete',
  'operationsSignoff',
];
export function allCutoverBlockersCleared(blockers) {
  return (
    counterGates.every((key) => Number.isSafeInteger(blockers[key]) && blockers[key] === 0) &&
    evidenceGates.every((key) => blockers[key] === true)
  );
}
export async function reviewReadiness(client, plan) {
  const name = (await client.query('SELECT current_database() AS db')).rows[0].db;
  assertStagingTarget(name, name);
  const snap = (
    await client.query(
      'SELECT load_state,expected_counts FROM legacy_woo.snapshot WHERE snapshot_key=$1',
      [plan.snapshotKey],
    )
  ).rows;
  if (
    snap.length !== 1 ||
    snap[0].load_state !== 'complete' ||
    Number(snap[0].expected_counts.orders) !== plan.counts.orders
  )
    throw new Error('Archived snapshot incomplete');
  const orderHistory = (
    await client.query(
      'SELECT count(*)::int n FROM legacy_woo.handover_revision_history WHERE snapshot_key=$1',
      [plan.snapshotKey],
    )
  ).rows[0].n;
  if (orderHistory !== plan.counts.orders) throw new Error('Handover history mismatch');
  const active = (
    await client.query(
      "SELECT count(*)::int n FROM legacy_woo.handover_queue WHERE reviewed_state<>'pending' " +
        "OR operational_owner<>'woocommerce'",
    )
  ).rows[0].n;
  if (active) throw new Error('Unapproved operational ownership attempted');
  const stats = (
    await client.query(
      'SELECT count(*)::int total, ' +
        'count(*) FILTER (WHERE requires_status_approval)::int custom_status_count, ' +
        'count(*) FILTER (WHERE requires_payment_evidence)::int financial_review_count, ' +
        'count(*) FILTER (WHERE requires_fulfillment_evidence)::int fulfillment_review_count, ' +
        'count(*) FILTER (WHERE guest_order)::int guest_count ' +
        'FROM legacy_woo.handover_queue WHERE snapshot_key=$1',
      [plan.snapshotKey],
    )
  ).rows[0];
  if (stats.total !== plan.counts.orders)
    throw new Error('Stale or incomplete handover queue for this snapshot');
  const catalogRows = (
    await client.query(
      'SELECT mapping_state,count(*)::int n FROM woo_legacy_stage.catalog_crosswalk_rehearsal ' +
        'WHERE snapshot_key=$1 GROUP BY mapping_state',
      [plan.snapshotKey],
    )
  ).rows;
  const catalog = Object.fromEntries(catalogRows.map((row) => [row.mapping_state, row.n]));
  const missingCatalog = [
    'needs_catalog_creation',
    'variable_candidate_pending',
    'variation_pending',
  ].reduce((n, key) => n + Number(catalog[key] || 0), 0);
  const blockers = {
    missingCatalogMappings: missingCatalog,
    unapprovedLegacyStatuses: stats.custom_status_count,
    financialRecordsWithoutExternalEvidence: stats.financial_review_count,
    shippingHandoverWithoutCarrierEvidence: stats.fulfillment_review_count,
    sourceFreezeEvidencePresent: false,
    finalDeltaApproved: false,
    verifiedPspSettlementAndRefunds: false,
    verifiedShippingTracking: false,
    runtimeImporterE2eComplete: false,
    operationsSignoff: false,
  };
  // Numeric blocker counters must reach zero; independently verified evidence flags must be true.
  // A generic `every(value === true)` incorrectly rejects zero and makes eventual closure
  // impossible even after each operational gate receives real authorization.
  const ready = allCutoverBlockersCleared(blockers);
  return {
    mode: 'read_only_production_cutover_preflight',
    sourceSnapshotKey: plan.snapshotKey,
    sourceOrders: plan.counts.orders,
    archiveHistory: orderHistory,
    queue: stats,
    catalog,
    blockers,
    productionCutoverReady: ready,
  };
}
async function run() {
  const snapshot = arg('--snapshot'),
    env = arg('--env-file');
  if (!snapshot || !env) throw new Error('--snapshot and --env-file required');
  const plan = await buildStagingPlan(snapshot);
  const uri = parseStagingUrl(await readFile(resolve(env), 'utf8'));
  const db = decodeURIComponent(new URL(uri).pathname.slice(1));
  assertStagingTarget(db, arg('--confirm-db'));
  const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
  const { Client } = require('pg');
  const c = new Client({ connectionString: uri });
  await c.connect();
  try {
    const report = await reviewReadiness(c, plan);
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    if (process.argv.includes('--assert-ready') && !report.productionCutoverReady)
      process.exitCode = 2;
  } finally {
    await c.end();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  run().catch((err) => {
    process.stderr.write(String(err?.message ?? err) + '\n');
    process.exitCode = 1;
  });
