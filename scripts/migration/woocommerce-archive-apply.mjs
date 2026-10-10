import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildStagingPlan, assertStagingTarget } from './woocommerce-stage-import.mjs';
import { LEGACY_WOO_DDL } from '../../apps/api/migrations/0066_legacy_woocommerce_archive.js';
import { CUSTOMERS, ORDERS, LINES } from './woocommerce-archive-queries.mjs';
import {
  PREFLIGHTORDERS,
  PREFLIGHTLINES,
  VERIFY,
  VERIFYLINES,
} from './woocommerce-archive-validation.mjs';

const KINDS = ['categories', 'products', 'variations', 'customers', 'orders', 'reviews'];
function arg(name) {
  const index = process.argv.indexOf(name);
  return index < 0 ? undefined : process.argv[index + 1];
}
export function parseStagingUrl(content) {
  const lines = content.split(/\r?\n/).filter((line) => line.startsWith('DARO_WC_STAGING_DB_URL='));
  if (lines.length !== 1) throw new Error('Exactly one staging URL is required');
  return lines[0]
    .slice(lines[0].indexOf('=') + 1)
    .trim()
    .replace(/^['"]|['"]$/g, '');
}
export async function applyArchive(client, plan) {
  const database = (await client.query('SELECT current_database() db')).rows[0].db;
  assertStagingTarget(database, database);
  const stage = (
    await client.query(
      'SELECT source_origin,captured_at,completed_at,expected_counts,load_state ' +
        'FROM woo_legacy_stage.source_snapshot WHERE snapshot_key=$1',
      [plan.snapshotKey],
    )
  ).rows;
  if (
    stage.length !== 1 ||
    stage[0].load_state !== 'complete' ||
    stage[0].source_origin !== plan.sourceOrigin ||
    new Date(stage[0].captured_at).toISOString() !== plan.capturedAt ||
    new Date(stage[0].completed_at).toISOString() !== plan.completedAt ||
    KINDS.some((k) => Number(stage[0].expected_counts[k]) !== plan.counts[k])
  )
    throw new Error('Staged source does not match verified complete manifest');
  await client.query('BEGIN');
  try {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [plan.snapshotKey]);
    const stageRows = (
      await client.query(
        'SELECT resource_kind,count(*)::int n FROM woo_legacy_stage.source_record ' +
          'WHERE snapshot_key=$1 GROUP BY resource_kind',
        [plan.snapshotKey],
      )
    ).rows;
    const got = new Map(stageRows.map((r) => [r.resource_kind, r.n]));
    if (got.size !== KINDS.length || KINDS.some((k) => got.get(k) !== plan.counts[k]))
      throw new Error('Source staging record count mismatch');
    if ((await client.query(PREFLIGHTORDERS, [plan.snapshotKey])).rows[0].n)
      throw new Error('Invalid source currency, money or order payload');
    if ((await client.query(PREFLIGHTLINES, [plan.snapshotKey])).rows[0].n)
      throw new Error('Invalid source Order line money, quantity or title');
    await client.query(LEGACY_WOO_DDL);
    await client.query(
      'INSERT INTO legacy_woo.snapshot(snapshot_key,source_origin,captured_at,completed_at,expected_counts) ' +
        'VALUES ($1,$2,$3,$4,$5::jsonb) ON CONFLICT DO NOTHING',
      [
        plan.snapshotKey,
        plan.sourceOrigin,
        plan.capturedAt,
        plan.completedAt,
        JSON.stringify(plan.counts),
      ],
    );
    const previous = (
      await client.query(
        'SELECT source_origin,captured_at,completed_at,expected_counts,load_state ' +
          'FROM legacy_woo.snapshot WHERE snapshot_key=$1 FOR UPDATE',
        [plan.snapshotKey],
      )
    ).rows[0];
    if (
      previous.source_origin !== plan.sourceOrigin ||
      new Date(previous.captured_at).toISOString() !== plan.capturedAt ||
      new Date(previous.completed_at).toISOString() !== plan.completedAt ||
      KINDS.some((k) => Number(previous.expected_counts[k]) !== plan.counts[k])
    )
      throw new Error('Conflicting archive snapshot identity');
    await client.query(CUSTOMERS, [plan.snapshotKey]);
    await client.query(ORDERS, [plan.snapshotKey]);
    await client.query(LINES, [plan.snapshotKey]);
    const stats = (await client.query(VERIFY, [plan.snapshotKey])).rows[0];
    const lineMismatch = (await client.query(VERIFYLINES, [plan.snapshotKey])).rows[0].n;
    const sourceLines = (
      await client.query(
        "SELECT COALESCE(SUM(jsonb_array_length(source_payload->'line_items')),0)::int n " +
          "FROM woo_legacy_stage.source_record WHERE snapshot_key=$1 AND resource_kind='orders'",
        [plan.snapshotKey],
      )
    ).rows[0].n;
    if (
      stats.customers !== plan.counts.customers ||
      stats.orders !== plan.counts.orders ||
      stats.lines !== sourceLines ||
      lineMismatch ||
      stats.customer_hash_conflicts ||
      stats.order_hash_conflicts ||
      stats.unsafe_identity ||
      stats.unsafe_operations
    )
      throw new Error('Archive counts, hashes or side-effect invariants failed');
    await client.query(
      "UPDATE legacy_woo.snapshot SET load_state='complete',loaded_at=COALESCE(loaded_at,now()) " +
        'WHERE snapshot_key=$1',
      [plan.snapshotKey],
    );
    await client.query('COMMIT');
    return {
      mode: 'legacy_archive_committed_no_commerce_side_effects',
      snapshotKey: plan.snapshotKey,
      counts: {
        customers: stats.customers,
        orders: stats.orders,
        lines: stats.lines,
        guestOrders: stats.guest_orders,
      },
      totalIrr: stats.total_irr,
      customerAuthenticationClaims: stats.unsafe_identity,
      operationalOrdersCreated: 0,
      paymentsCreated: 0,
      shipmentsRegistered: 0,
      inventoryMovementsCreated: 0,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
async function run() {
  const snapshot = arg('--snapshot');
  if (!snapshot) throw new Error('--snapshot required');
  const plan = await buildStagingPlan(snapshot);
  if (!process.argv.includes('--apply')) {
    console.log(JSON.stringify({ mode: 'plan_only', counts: plan.counts }));
    return;
  }
  const envPath = arg('--env-file');
  if (!envPath) throw new Error('--env-file required');
  const url = parseStagingUrl(await readFile(resolve(envPath), 'utf8'));
  const parsed = new URL(url);
  const db = decodeURIComponent(parsed.pathname.slice(1));
  assertStagingTarget(db, arg('--confirm-db'));
  const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
  const { Client } = require('pg');
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    console.log(JSON.stringify(await applyArchive(client, plan), null, 2));
  } finally {
    await client.end();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  run().catch((err) => {
    process.stderr.write(String(err?.message ?? err) + '\n');
    process.exitCode = 1;
  });
