import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertStagingTarget, buildStagingPlan } from './woocommerce-stage-import.mjs';

function arg(name) {
  const i = process.argv.indexOf(name);
  return i < 0 ? undefined : process.argv[i + 1];
}
export function moneyIrtToIrr(value) {
  if (!/^[0-9]+(\.[0-9]{1,6})?$/.test(String(value ?? ''))) throw new Error('Invalid IRT amount');
  const [integer, decimal = ''] = String(value).split('.');
  const millionth = BigInt(integer) * 1000000n + BigInt(decimal.padEnd(6, '0'));
  if ((millionth * 10n) % 1000000n !== 0n) throw new Error('Fractional IRR amount');
  return String((millionth * 10n) / 1000000n);
}
export function classifyOrder(row) {
  const status = String(row.status ?? '');
  const paid = Boolean(row.date_paid || row.date_paid_gmt);
  return {
    needsStatusApproval: !['completed', 'cancelled', 'failed', 'processing', 'on-hold'].includes(
      status,
    ),
    needsPaymentReconciliation:
      (paid && ['failed', 'cancelled'].includes(status)) ||
      ['pws-returned', 'pws-deleted', 'pws-need-review'].includes(status),
    needsHandoverReview: [
      'processing',
      'on-hold',
      'pws-packaged',
      'pws-post',
      'pws-shipping',
      'pws-ready-to-ship',
      'pws-courier',
      'pws-in-stock',
      'pws-need-review',
    ].includes(status),
    operationalApplyAllowed: false,
  };
}

const DDL =
  "\nCREATE TABLE IF NOT EXISTS woo_legacy_stage.customer_rehearsal(\n snapshot_key char(64) NOT NULL REFERENCES woo_legacy_stage.source_snapshot(snapshot_key),\n source_customer_id bigint NOT NULL,\n row_sha256 char(64) NOT NULL,\n has_email boolean NOT NULL,\n has_billing_phone boolean NOT NULL,\n verified_mobile boolean NOT NULL DEFAULT false CHECK(verified_mobile=false),\n PRIMARY KEY(snapshot_key,source_customer_id)\n);\nCREATE TABLE IF NOT EXISTS woo_legacy_stage.order_rehearsal(\n snapshot_key char(64) NOT NULL REFERENCES woo_legacy_stage.source_snapshot(snapshot_key),\n source_order_id bigint NOT NULL,\n row_sha256 char(64) NOT NULL,\n source_customer_id bigint, is_guest boolean NOT NULL,\n source_status text NOT NULL,\n source_currency text NOT NULL CHECK(source_currency='IRT'),\n total_irr numeric(38,0) NOT NULL CHECK(total_irr>=0),\n shipping_irr numeric(38,0) NOT NULL CHECK(shipping_irr>=0),\n discount_irr numeric(38,0) NOT NULL CHECK(discount_irr>=0),\n paid_timestamp_present boolean NOT NULL,\n needs_status_approval boolean NOT NULL,\n needs_payment_reconciliation boolean NOT NULL,\n needs_handover_review boolean NOT NULL,\n operational_apply_allowed boolean NOT NULL DEFAULT false CHECK(operational_apply_allowed=false),\n PRIMARY KEY(snapshot_key,source_order_id)\n);\nCREATE TABLE IF NOT EXISTS woo_legacy_stage.order_line_rehearsal(\n snapshot_key char(64) NOT NULL,\n source_order_id bigint NOT NULL,\n position int NOT NULL CHECK(position>=0),\n source_line_id bigint NOT NULL CHECK(source_line_id>0),\n source_product_id bigint,\n source_variation_id bigint,\n quantity integer NOT NULL CHECK(quantity>0),\n subtotal_irr numeric(38,0) NOT NULL CHECK(subtotal_irr>=0),\n total_irr numeric(38,0) NOT NULL CHECK(total_irr>=0),\n PRIMARY KEY(snapshot_key,source_order_id,position),\n FOREIGN KEY(snapshot_key,source_order_id)\n REFERENCES woo_legacy_stage.order_rehearsal(snapshot_key,source_order_id)\n);\nCREATE TABLE IF NOT EXISTS woo_legacy_stage.variation_rehearsal(\n snapshot_key char(64) NOT NULL REFERENCES woo_legacy_stage.source_snapshot(snapshot_key),\n source_variation_id bigint NOT NULL,\n source_parent_id bigint NOT NULL,\n attributes jsonb NOT NULL CHECK(jsonb_typeof(attributes)='array'),\n mapping_approved boolean NOT NULL DEFAULT false CHECK(mapping_approved=false),\n PRIMARY KEY(snapshot_key,source_variation_id)\n);\n";
const MONEY_VALIDATION =
  "\nWITH fields AS (\n SELECT source_payload->>'currency' currency,source_payload->>'total' a,\n source_payload->>'shipping_total' b,source_payload->>'discount_total' c\n FROM woo_legacy_stage.source_record\n WHERE snapshot_key=$1 AND resource_kind='orders'\n)\nSELECT count(*)::int n FROM fields\nWHERE currency<>'IRT'\n OR a !~ '^[0-9]+(\\.[0-9]{1,6})?$'\n OR b !~ '^[0-9]+(\\.[0-9]{1,6})?$'\n OR c !~ '^[0-9]+(\\.[0-9]{1,6})?$'\n OR (CASE WHEN a ~ '^[0-9]+(\\.[0-9]{1,6})?$' THEN (a::numeric*10)%1<>0 ELSE true END)\n OR (CASE WHEN b ~ '^[0-9]+(\\.[0-9]{1,6})?$' THEN (b::numeric*10)%1<>0 ELSE true END)\n OR (CASE WHEN c ~ '^[0-9]+(\\.[0-9]{1,6})?$' THEN (c::numeric*10)%1<>0 ELSE true END)\n";
const LINE_VALIDATION =
  "\nSELECT count(*)::int n FROM woo_legacy_stage.source_record r\nCROSS JOIN LATERAL jsonb_array_elements(r.source_payload->'line_items') item\nWHERE r.snapshot_key=$1 AND r.resource_kind='orders'\n AND ((item->>'quantity') !~ '^[1-9][0-9]*$'\n OR (item->>'total') !~ '^[0-9]+(\\.[0-9]{1,6})?$'\n OR (item->>'subtotal') !~ '^[0-9]+(\\.[0-9]{1,6})?$'\n OR (CASE WHEN item->>'total' ~ '^[0-9]+(\\.[0-9]{1,6})?$'\n THEN ((item->>'total')::numeric*10)%1<>0 ELSE true END)\n OR (CASE WHEN item->>'subtotal' ~ '^[0-9]+(\\.[0-9]{1,6})?$'\n THEN ((item->>'subtotal')::numeric*10)%1<>0 ELSE true END))\n";
const PROJECTIONS = [
  {
    table: 'customer_rehearsal',
    expected: 'customers',
    sql: "\nINSERT INTO woo_legacy_stage.customer_rehearsal\n(snapshot_key,source_customer_id,row_sha256,has_email,has_billing_phone)\nSELECT snapshot_key,source_id,row_sha256,\n coalesce(length(btrim(source_payload->>'email'))>0,false),\n coalesce(length(btrim(source_payload#>>'{billing,phone}'))>0,false)\nFROM woo_legacy_stage.source_record\nWHERE snapshot_key=$1 AND resource_kind='customers'\nON CONFLICT DO NOTHING",
  },
  {
    table: 'order_rehearsal',
    expected: 'orders',
    sql: "\nINSERT INTO woo_legacy_stage.order_rehearsal\n(snapshot_key,source_order_id,row_sha256,source_customer_id,is_guest,\nsource_status,source_currency,total_irr,shipping_irr,discount_irr,\npaid_timestamp_present,needs_status_approval,needs_payment_reconciliation,needs_handover_review)\nSELECT snapshot_key,source_id,row_sha256,\n nullif((source_payload->>'customer_id')::bigint,0),\n coalesce((source_payload->>'customer_id')::bigint,0)=0,\n source_payload->>'status',source_payload->>'currency',\n (source_payload->>'total')::numeric*10,\n (source_payload->>'shipping_total')::numeric*10,\n (source_payload->>'discount_total')::numeric*10,\n coalesce(source_payload->>'date_paid',source_payload->>'date_paid_gmt') IS NOT NULL,\n source_payload->>'status' NOT IN ('completed','cancelled','failed','processing','on-hold'),\n ((source_payload->>'status') IN ('failed','cancelled')\n AND coalesce(source_payload->>'date_paid',source_payload->>'date_paid_gmt') IS NOT NULL)\n OR source_payload->>'status' IN ('pws-returned','pws-deleted','pws-need-review'),\n source_payload->>'status' IN ('processing','on-hold','pws-packaged','pws-post',\n 'pws-shipping','pws-ready-to-ship','pws-courier','pws-in-stock','pws-need-review')\nFROM woo_legacy_stage.source_record WHERE snapshot_key=$1 AND resource_kind='orders'\nON CONFLICT DO NOTHING",
  },
  {
    table: 'order_line_rehearsal',
    expected: null,
    sql: "\nINSERT INTO woo_legacy_stage.order_line_rehearsal\n(snapshot_key,source_order_id,position,source_line_id,source_product_id,\nsource_variation_id,quantity,subtotal_irr,total_irr)\nSELECT r.snapshot_key,r.source_id,(item.ordinality-1)::int,\n (item.value->>'id')::bigint,nullif((item.value->>'product_id')::bigint,0),\n nullif((item.value->>'variation_id')::bigint,0),\n (item.value->>'quantity')::int,\n (item.value->>'subtotal')::numeric*10,(item.value->>'total')::numeric*10\nFROM woo_legacy_stage.source_record r\nCROSS JOIN LATERAL jsonb_array_elements(r.source_payload->'line_items')\n WITH ORDINALITY AS item(value,ordinality)\nWHERE r.snapshot_key=$1 AND r.resource_kind='orders'\nON CONFLICT DO NOTHING",
  },
  {
    table: 'variation_rehearsal',
    expected: 'variations',
    sql: "\nINSERT INTO woo_legacy_stage.variation_rehearsal\n(snapshot_key,source_variation_id,source_parent_id,attributes)\nSELECT snapshot_key,source_id,source_parent_id,\n coalesce(source_payload->'attributes','[]'::jsonb)\nFROM woo_legacy_stage.source_record\nWHERE snapshot_key=$1 AND resource_kind='variations'\nON CONFLICT DO NOTHING",
  },
];

export async function rehearsal(client, plan) {
  const db = (await client.query('SELECT current_database() AS db')).rows[0].db;
  assertStagingTarget(db, db);
  const snapshot = await client.query(
    'SELECT load_state,expected_counts FROM woo_legacy_stage.source_snapshot WHERE snapshot_key=$1',
    [plan.snapshotKey],
  );
  if (snapshot.rowCount !== 1 || snapshot.rows[0].load_state !== 'complete')
    throw new Error('Complete source staging required');
  for (const [k, v] of Object.entries(plan.counts))
    if (Number(snapshot.rows[0].expected_counts[k]) !== v)
      throw new Error('Staging manifest count mismatch');
  const invalidMoney = await client.query(MONEY_VALIDATION, [plan.snapshotKey]);
  if (invalidMoney.rows[0].n) throw new Error('Currency/amount invalid for integer IRR projection');
  const invalidLines = await client.query(LINE_VALIDATION, [plan.snapshotKey]);
  if (invalidLines.rows[0].n) throw new Error('Order-line amount/quantity invalid');
  await client.query(DDL);
  const counts = {};
  for (const resource of PROJECTIONS) {
    await client.query('BEGIN');
    try {
      await client.query(resource.sql, [plan.snapshotKey]);
      const result = await client.query(
        'SELECT count(*)::int n FROM woo_legacy_stage.' + resource.table + ' WHERE snapshot_key=$1',
        [plan.snapshotKey],
      );
      counts[resource.table] = result.rows[0].n;
      if (resource.expected && counts[resource.table] !== plan.counts[resource.expected])
        throw new Error('Projection count mismatch: ' + resource.table);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    }
  }
  await client.query(
    'UPDATE woo_legacy_stage.order_rehearsal o SET ' +
      "needs_status_approval=(r.source_payload->>'status') NOT IN " +
      "('completed','cancelled','failed','processing','on-hold')," +
      'needs_payment_reconciliation= ' +
      "((r.source_payload->>'status') IN ('failed','cancelled') " +
      "AND coalesce(r.source_payload->>'date_paid',r.source_payload->>'date_paid_gmt') IS NOT NULL) " +
      "OR r.source_payload->>'status' IN ('pws-returned','pws-deleted','pws-need-review') " +
      'FROM woo_legacy_stage.source_record r ' +
      "WHERE r.snapshot_key=$1 AND r.resource_kind='orders' " +
      'AND o.snapshot_key=r.snapshot_key AND o.source_order_id=r.source_id',
    [plan.snapshotKey],
  );
  const flagSql = [
    'SELECT count(*) FILTER (WHERE needs_status_approval)::int custom_status_orders,',
    'count(*) FILTER (WHERE needs_payment_reconciliation)::int payment_review_orders,',
    'count(*) FILTER (WHERE needs_handover_review)::int handover_review_orders,',
    'count(*) FILTER (WHERE is_guest)::int guest_orders,',
    'count(*) FILTER (WHERE operational_apply_allowed)::int operational_apply_allowed',
    'FROM woo_legacy_stage.order_rehearsal WHERE snapshot_key=$1',
  ].join(' ');
  const flags = (await client.query(flagSql, [plan.snapshotKey])).rows[0];
  if (flags.operational_apply_allowed !== 0) throw new Error('Unsafe operational apply');
  return {
    mode: 'isolated_rehearsal_no_operational_mutation',
    snapshotKey: plan.snapshotKey,
    counts,
    flags,
  };
}
async function run() {
  const source = arg('--snapshot');
  if (!source) throw new Error('--snapshot is required');
  const plan = await buildStagingPlan(source);
  if (!process.argv.includes('--apply')) {
    console.log(JSON.stringify({ mode: 'plan_only', counts: plan.counts }));
    return;
  }
  const path = arg('--env-file');
  if (!path) throw new Error('--env-file required');
  const env = await readFile(resolve(path), 'utf8');
  const line = env.split(/\r?\n/).find((s) => s.startsWith('DARO_WC_STAGING_DB_URL='));
  if (!line) throw new Error('Staging DB URL missing');
  const uri = line
    .slice(line.indexOf('=') + 1)
    .trim()
    .replace(/^['"]|['"]$/g, '');
  let name;
  try {
    name = decodeURIComponent(new URL(uri).pathname.slice(1));
  } catch {
    throw new Error('Invalid staging DB URL');
  }
  assertStagingTarget(name, arg('--confirm-db'));
  const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
  const { Client } = require('pg');
  const client = new Client({ connectionString: uri });
  await client.connect();
  try {
    console.log(JSON.stringify(await rehearsal(client, plan), null, 2));
  } finally {
    await client.end();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  run().catch((e) => {
    process.stderr.write(String(e?.message ?? e) + '\n');
    process.exitCode = 1;
  });
