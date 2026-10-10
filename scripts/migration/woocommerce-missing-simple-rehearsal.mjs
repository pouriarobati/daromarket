import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { createReadStream } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { buildStagingPlan, assertStagingTarget } from './woocommerce-stage-import.mjs';

function arg(name) {
  const pos = process.argv.indexOf(name);
  return pos < 0 ? undefined : process.argv[pos + 1];
}
export function safeStagingCloneUrl(envContent, expectedDb) {
  const line = envContent.split(/\r?\n/).find((s) => s.startsWith('DARO_MIGRATION_DB_URL='));
  if (!line) throw new Error('Missing source-target connection URL');
  const raw = line
    .slice(line.indexOf('=') + 1)
    .trim()
    .replace(/^['"]|['"]$/g, '');
  const uri = new URL(raw);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(uri.hostname))
    throw new Error('Only local PostgreSQL staging clones are allowed');
  if (decodeURIComponent(uri.pathname.slice(1)) !== 'daromarket')
    throw new Error('Expected development baseline database');
  assertStagingTarget(expectedDb, expectedDb);
  uri.pathname = '/' + expectedDb;
  return uri.toString();
}
export async function collectMissingSimple({ snapshotPath, dryRunPath }) {
  const plan = await buildStagingPlan(snapshotPath);
  const dryRun = JSON.parse(await readFile(resolve(dryRunPath), 'utf8'));
  if (
    dryRun.snapshot?.capturedAt !== plan.capturedAt ||
    dryRun.catalogCrosswalk?.automaticTitleMatchingUsed !== false
  )
    throw new Error('Catalog crosswalk evidence does not match source');
  const gaps = dryRun.catalogCrosswalk.missingCurrentSimpleProducts;
  if (!Array.isArray(gaps) || gaps.length > 1000) throw new Error('Bad missing-product crosswalk');
  const ids = new Set(gaps.map((p) => p.sourceProductId));
  if (ids.size !== gaps.length) throw new Error('Duplicate missing Product ID');
  const rows = [];
  const lines = createInterface({
    input: createReadStream(resolve(snapshotPath, 'products.jsonl'), { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    if (!line) continue;
    const product = JSON.parse(line);
    if (!ids.has(product.id)) continue;
    if (product.type !== 'simple') throw new Error('Missing Product must be simple');
    const title = String(product.name ?? '').trim();
    if (!title || title.length > 300) throw new Error('Unusable Product title');
    rows.push({ sourceId: product.id, title });
  }
  if (rows.length !== ids.size) throw new Error('Missing Product source identities');
  rows.sort((a, b) => a.sourceId - b.sourceId);
  return { plan, rows };
}
export async function applySimpleDrafts(client, rows) {
  const db = (await client.query('SELECT current_database() db')).rows[0].db;
  assertStagingTarget(db, db);
  const before = (
    await client.query(
      'SELECT (SELECT count(*)::int FROM product) products,' +
        ' (SELECT count(*)::int FROM sku) skus,' +
        ' (SELECT count(*)::int FROM commerce_order) orders',
    )
  ).rows[0];
  let created = 0;
  await client.query('BEGIN');
  try {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('woo-missing-simples'))");
    for (const item of rows) {
      const code = 'LEGACY-WC-' + item.sourceId;
      const existing = (
        await client.query(
          'SELECT s.id,s.product_id,s.status,p.status product_status FROM sku s ' +
            'JOIN product p ON p.id=s.product_id WHERE s.code=$1',
          [code],
        )
      ).rows;
      if (existing.length > 1) throw new Error('Duplicated stable legacy SKU');
      if (existing.length) {
        // Only previously staged drafts can be reused. Never mutate existing published products.
        if (existing[0].status !== 'disabled' || existing[0].product_status !== 'draft')
          throw new Error('Source Product ID now maps to non-staged operational Product');
        continue;
      }
      const productId = randomUUID(),
        skuId = randomUUID();
      await client.query(
        'INSERT INTO product (id,title,status,created_by_service_code,updated_by_service_code) ' +
          "VALUES ($1,$2,'draft','woocommerce-staging-import','woocommerce-staging-import')",
        [productId, item.title],
      );
      await client.query(
        'INSERT INTO sku (id,product_id,option_signature,code,status,created_by_service_code,updated_by_service_code) ' +
          "VALUES ($1,$2,'',$3,'disabled','woocommerce-staging-import','woocommerce-staging-import')",
        [skuId, productId, code],
      );
      created++;
    }
    const after = (
      await client.query(
        'SELECT (SELECT count(*)::int FROM product) products,' +
          ' (SELECT count(*)::int FROM sku) skus,' +
          ' (SELECT count(*)::int FROM commerce_order) orders',
      )
    ).rows[0];
    if (
      after.orders !== before.orders ||
      after.products !== before.products + created ||
      after.skus !== before.skus + created
    )
      throw new Error('Draft Catalog row-count or operational-order invariant failed');
    await client.query('COMMIT');
    return {
      mode: 'isolated_catalog_drafts_only',
      created,
      reused: rows.length - created,
      after,
      activeProductsCreated: 0,
      activeSkusCreated: 0,
      productionDataChanged: false,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
async function run() {
  const snapshot = arg('--snapshot'),
    report = arg('--report');
  if (!snapshot || !report) throw new Error('--snapshot and --report required');
  const { rows } = await collectMissingSimple({ snapshotPath: snapshot, dryRunPath: report });
  if (!process.argv.includes('--apply')) {
    console.log(JSON.stringify({ mode: 'plan_only', missingSimpleProducts: rows.length }));
    return;
  }
  const envPath = arg('--env-file');
  if (!envPath) throw new Error('--env-file required');
  const db = arg('--confirm-db');
  assertStagingTarget(db, db);
  if (db !== 'daromarket_cutover_staging')
    throw new Error('Only the dedicated cloned staging target is supported');
  const uri = safeStagingCloneUrl(await readFile(resolve(envPath), 'utf8'), db);
  const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
  const { Client } = require('pg');
  const c = new Client({ connectionString: uri });
  await c.connect();
  try {
    console.log(JSON.stringify(await applySimpleDrafts(c, rows), null, 2));
  } finally {
    await c.end();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  run().catch((error) => {
    process.stderr.write(String(error?.message ?? error) + '\n');
    process.exitCode = 1;
  });
