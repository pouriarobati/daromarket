import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildStagingPlan, assertStagingTarget } from './woocommerce-stage-import.mjs';
import { parseStagingUrl } from './woocommerce-archive-apply.mjs';
import { LEGACY_HANDOVER_DDL } from '../../apps/api/migrations/0067_legacy_woocommerce_handover_queue.js';

const SQL_INSERT =
  "\nINSERT INTO legacy_woo.handover_queue (\n source_order_id,snapshot_key,source_row_sha256,source_status,\n source_customer_id,guest_order,source_modified_at,\n requires_status_approval,requires_payment_evidence,requires_fulfillment_evidence\n)\nSELECT o.source_order_id,o.snapshot_key,o.source_row_sha256,o.source_status,\n o.source_customer_id,o.is_guest,o.source_modified_at,\n o.source_status NOT IN ('completed','cancelled','failed','processing','on-hold'),\n ((o.source_status IN ('cancelled','failed') AND o.source_paid_at IS NOT NULL)\n  OR o.source_status IN ('pws-returned','pws-deleted','pws-need-review')),\n o.source_status IN ('processing','on-hold','pws-packaged','pws-post',\n  'pws-shipping','pws-ready-to-ship','pws-courier','pws-in-stock','pws-need-review')\nFROM legacy_woo.order_revision o\nWHERE o.snapshot_key=$1\nON CONFLICT (source_order_id)\n DO UPDATE SET\n  snapshot_key=EXCLUDED.snapshot_key,\n  source_row_sha256=EXCLUDED.source_row_sha256,\n  source_status=EXCLUDED.source_status,\n  source_customer_id=EXCLUDED.source_customer_id,\n  guest_order=EXCLUDED.guest_order,\n  source_modified_at=EXCLUDED.source_modified_at,\n  requires_status_approval=EXCLUDED.requires_status_approval,\n  requires_payment_evidence=EXCLUDED.requires_payment_evidence,\n  requires_fulfillment_evidence=EXCLUDED.requires_fulfillment_evidence,\n  updated_at=now()\n WHERE EXISTS (\n  SELECT 1 FROM legacy_woo.snapshot old_snapshot\n  JOIN legacy_woo.snapshot next_snapshot ON next_snapshot.snapshot_key=EXCLUDED.snapshot_key\n  WHERE old_snapshot.snapshot_key=legacy_woo.handover_queue.snapshot_key\n  AND next_snapshot.captured_at>old_snapshot.captured_at\n )\n";
const SQL_HISTORY =
  '\nINSERT INTO legacy_woo.handover_revision_history(\n source_order_id,snapshot_key,source_row_sha256,source_status\n)\nSELECT source_order_id,snapshot_key,source_row_sha256,source_status\nFROM legacy_woo.order_revision WHERE snapshot_key=$1\nON CONFLICT DO NOTHING\n';
const SQL_STATS =
  "\nSELECT COUNT(*)::int all_orders,\n COUNT(*) FILTER (WHERE requires_status_approval)::int custom_status_orders,\n COUNT(*) FILTER (WHERE requires_payment_evidence)::int payment_review_orders,\n COUNT(*) FILTER (WHERE requires_fulfillment_evidence)::int fulfillment_review_orders,\n COUNT(*) FILTER (WHERE guest_order)::int guest_orders,\n COUNT(*) FILTER (WHERE operational_owner<>'woocommerce' OR reviewed_state<>'pending')::int unauthorized_takeovers\nFROM legacy_woo.handover_queue q\nWHERE EXISTS (\n SELECT 1 FROM legacy_woo.order_revision o\n WHERE o.snapshot_key=$1 AND o.source_order_id=q.source_order_id\n)\n";

function arg(name) {
  const index = process.argv.indexOf(name);
  return index < 0 ? undefined : process.argv[index + 1];
}
export async function reconcileHandover(client, plan) {
  const db = (await client.query('SELECT current_database() db')).rows[0].db;
  assertStagingTarget(db, db);
  await client.query('BEGIN');
  try {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('woo-handover-queue'))");
    const row = (
      await client.query(
        'SELECT source_origin,captured_at,expected_counts,load_state FROM legacy_woo.snapshot WHERE snapshot_key=$1 FOR SHARE',
        [plan.snapshotKey],
      )
    ).rows[0];
    if (
      !row ||
      row.source_origin !== plan.sourceOrigin ||
      row.load_state !== 'complete' ||
      new Date(row.captured_at).toISOString() !== plan.capturedAt ||
      Number(row.expected_counts.orders) !== plan.counts.orders
    )
      throw new Error('No matching completed immutable WooCommerce archive');
    await client.query(LEGACY_HANDOVER_DDL);
    const preflight = (
      await client.query(
        'SELECT count(*)::int n FROM legacy_woo.order_revision WHERE snapshot_key=$1',
        [plan.snapshotKey],
      )
    ).rows[0].n;
    if (preflight !== plan.counts.orders) throw new Error('Archived Order count mismatch');
    await client.query(SQL_HISTORY, [plan.snapshotKey]);
    await client.query(SQL_INSERT, [plan.snapshotKey]);
    const result = (await client.query(SQL_STATS, [plan.snapshotKey])).rows[0];
    if (result.all_orders !== plan.counts.orders || result.unauthorized_takeovers)
      throw new Error('Handover queue reconciliation or safety guard failed');
    const stale = (
      await client.query(
        'SELECT count(*)::int n FROM legacy_woo.handover_queue q ' +
          'JOIN legacy_woo.order_revision o ON o.snapshot_key=$1 AND o.source_order_id=q.source_order_id ' +
          'JOIN legacy_woo.snapshot current_snapshot ON current_snapshot.snapshot_key=q.snapshot_key ' +
          'WHERE current_snapshot.captured_at <= (SELECT captured_at FROM legacy_woo.snapshot WHERE snapshot_key=$1) ' +
          'AND (q.source_row_sha256 <> o.source_row_sha256 OR q.snapshot_key <> o.snapshot_key)',
        [plan.snapshotKey],
      )
    ).rows[0].n;
    if (stale) throw new Error('Handover queue source identity mismatch');
    await client.query('COMMIT');
    return {
      mode: 'staging_handover_review_no_operational_apply',
      snapshotKey: plan.snapshotKey,
      counts: result,
      productionReady: false,
      pspVerified: false,
      carrierVerified: false,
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
    console.log(JSON.stringify({ mode: 'plan_only', sourceOrders: plan.counts.orders }));
    return;
  }
  const env = arg('--env-file');
  if (!env) throw new Error('--env-file required');
  const uri = parseStagingUrl(await readFile(resolve(env), 'utf8'));
  const database = decodeURIComponent(new URL(uri).pathname.slice(1));
  assertStagingTarget(database, arg('--confirm-db'));
  const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
  const { Client } = require('pg');
  const client = new Client({ connectionString: uri });
  await client.connect();
  try {
    console.log(JSON.stringify(await reconcileHandover(client, plan), null, 2));
  } finally {
    await client.end();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  run().catch((error) => {
    process.stderr.write(String(error?.message ?? error) + '\n');
    process.exitCode = 1;
  });
