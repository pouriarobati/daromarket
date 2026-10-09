import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { verifyWooCommerceSnapshot } from './woocommerce-verify-snapshot.mjs';

function arg(name, fallback = undefined) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function loadEnvFile(path) {
  if (!path) return;
  for (const line of fs.readFileSync(resolve(path), 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator < 1) throw new Error('Invalid env file line.');
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    )
      value = value.slice(1, -1);
    process.env[key] = value;
  }
}

async function forEachJsonLine(path, handler) {
  const lines = createInterface({
    input: createReadStream(path, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  let lineNumber = 0;
  for await (const line of lines) {
    if (!line) continue;
    lineNumber += 1;
    let value;
    try {
      value = JSON.parse(line);
    } catch {
      throw new Error('Invalid JSONL at ' + path + ' line ' + lineNumber + '.');
    }
    await handler(value, lineNumber);
  }
}

export function normalizeIranMobile(value) {
  let mobile = String(value ?? '')
    .trim()
    .replace(/[^0-9+]/g, '');
  if (mobile.startsWith('+98')) mobile = '0' + mobile.slice(3);
  else if (mobile.startsWith('0098')) mobile = '0' + mobile.slice(4);
  else if (mobile.startsWith('98') && mobile.length === 12) mobile = '0' + mobile.slice(2);
  else if (/^9\d{9}$/.test(mobile)) mobile = '0' + mobile;
  return /^09\d{9}$/.test(mobile) ? mobile : null;
}

function increment(map, key) {
  const normalized = String(key ?? 'unknown');
  map.set(normalized, (map.get(normalized) ?? 0) + 1);
}

function sortedObject(map) {
  return Object.fromEntries([...map.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

function sourceProductIdFromLegacySku(code) {
  const match = /^LEGACY-WC-(\d+)$/.exec(String(code ?? ''));
  return match ? Number(match[1]) : null;
}

function publicProductEvidence(product) {
  return {
    sourceProductId: Number(product.id),
    type: product.type,
    title: product.name,
    slug: decodeURIComponent(String(product.slug ?? '')),
  };
}

export async function analyzeCustomerSnapshot(snapshotDirectory) {
  const mobiles = new Map();
  const emails = new Map();
  const result = {
    total: 0,
    withValidMobile: 0,
    noMobile: 0,
    invalidMobile: 0,
    withEmail: 0,
    noEmail: 0,
    duplicateNormalizedMobileGroups: 0,
    duplicateNormalizedMobileRows: 0,
    duplicateEmailGroups: 0,
    duplicateEmailRows: 0,
  };

  await forEachJsonLine(resolve(snapshotDirectory, 'customers.jsonl'), (customer) => {
    result.total += 1;
    const phoneValues = [customer?.billing?.phone, customer?.shipping?.phone];
    const mobile = phoneValues.map(normalizeIranMobile).find(Boolean) ?? null;
    if (mobile) {
      result.withValidMobile += 1;
      mobiles.set(mobile, (mobiles.get(mobile) ?? 0) + 1);
    } else if (phoneValues.some((value) => String(value ?? '').trim())) result.invalidMobile += 1;
    else result.noMobile += 1;

    const email = String(customer?.email ?? '')
      .trim()
      .toLowerCase();
    if (email) {
      result.withEmail += 1;
      emails.set(email, (emails.get(email) ?? 0) + 1);
    } else result.noEmail += 1;
  });

  const duplicateMobileCounts = [...mobiles.values()].filter((count) => count > 1);
  const duplicateEmailCounts = [...emails.values()].filter((count) => count > 1);
  result.duplicateNormalizedMobileGroups = duplicateMobileCounts.length;
  result.duplicateNormalizedMobileRows = duplicateMobileCounts.reduce(
    (sum, count) => sum + count,
    0,
  );
  result.duplicateEmailGroups = duplicateEmailCounts.length;
  result.duplicateEmailRows = duplicateEmailCounts.reduce((sum, count) => sum + count, 0);
  return result;
}

export async function analyzeOrderSnapshot(snapshotDirectory) {
  const statuses = new Map();
  const paymentMethods = new Map();
  const result = {
    total: 0,
    registeredCustomerOrders: 0,
    guestOrders: 0,
    lineItems: 0,
    withPaidTimestamp: 0,
    statuses: {},
    paymentMethods: {},
  };

  await forEachJsonLine(resolve(snapshotDirectory, 'orders.jsonl'), (order) => {
    result.total += 1;
    if (Number(order.customer_id) > 0) result.registeredCustomerOrders += 1;
    else result.guestOrders += 1;
    result.lineItems += Array.isArray(order.line_items) ? order.line_items.length : 0;
    if (order.date_paid || order.date_paid_gmt) result.withPaidTimestamp += 1;
    increment(statuses, order.status);
    increment(paymentMethods, order.payment_method || 'none');
  });

  result.statuses = sortedObject(statuses);
  result.paymentMethods = sortedObject(paymentMethods);
  return result;
}

async function loadPg() {
  const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
  return require('pg');
}

async function targetEvidence(databaseUrl) {
  const { Client } = await loadPg();
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const counts = (
      await client.query(`
        select
          (select count(*)::int from product) products,
          (select count(*)::int from sku) skus,
          (select count(*)::int from customer_profile) customers,
          (select count(*)::int from commerce_order) orders,
          (select count(*)::int from commerce_order_line) order_lines
      `)
    ).rows[0];

    const productRows = (
      await client.query(`
        select p.id product_id,p.title,s.code
        from product p
        left join sku s on s.product_id=p.id
        order by p.id,s.id
      `)
    ).rows;

    const noSkuRoutes = (
      await client.query(`
        select p.id product_id,p.title,r.original_path,r.normalized_path
        from product p
        left join route_claim r on r.product_id=p.id
        where not exists(select 1 from sku s where s.product_id=p.id)
        order by p.title,p.id
      `)
    ).rows;

    return { counts, productRows, noSkuRoutes };
  } finally {
    await client.end();
  }
}

export async function buildTargetDryRun({ snapshotDirectory, databaseUrl }) {
  const snapshot = resolve(snapshotDirectory);
  const verified = await verifyWooCommerceSnapshot(snapshot);
  const manifest = JSON.parse(await fsp.readFile(resolve(snapshot, 'manifest.json'), 'utf8'));
  for (const required of ['products', 'variations', 'customers', 'orders'])
    if (!manifest.include.includes(required))
      throw new Error('Target dry-run requires snapshot resource: ' + required + '.');

  const target = await targetEvidence(databaseUrl);
  const sourceProducts = new Map();
  const simpleProducts = [];
  const variableProducts = [];
  await forEachJsonLine(resolve(snapshot, 'products.jsonl'), (product) => {
    const evidence = publicProductEvidence(product);
    sourceProducts.set(evidence.sourceProductId, evidence);
    if (evidence.type === 'simple') simpleProducts.push(evidence);
    else if (evidence.type === 'variable') variableProducts.push(evidence);
  });

  const targetLegacySourceIds = new Set();
  const targetLegacyRows = [];
  for (const row of target.productRows) {
    const sourceId = sourceProductIdFromLegacySku(row.code);
    if (!sourceId) continue;
    targetLegacySourceIds.add(sourceId);
    targetLegacyRows.push({
      sourceProductId: sourceId,
      targetProductId: row.product_id,
      targetTitle: row.title,
      targetSkuCode: row.code,
    });
  }

  const missingCurrentSimpleProducts = simpleProducts
    .filter((product) => !targetLegacySourceIds.has(product.sourceProductId))
    .sort((a, b) => a.sourceProductId - b.sourceProductId);

  const staleTargetLegacyProducts = targetLegacyRows
    .filter((row) => !sourceProducts.has(row.sourceProductId))
    .sort((a, b) => a.sourceProductId - b.sourceProductId);

  const variableParentCandidates = variableProducts.map((source) => {
    const exactTitle = target.noSkuRoutes.filter((row) => row.title === source.title);
    return {
      ...source,
      candidateCount: exactTitle.length,
      candidates: exactTitle.map((row) => ({
        targetProductId: row.product_id,
        targetTitle: row.title,
        targetOriginalPath: row.original_path,
      })),
      approvedMapping: false,
    };
  });

  const customerQuality = await analyzeCustomerSnapshot(snapshot);
  const orderQuality = await analyzeOrderSnapshot(snapshot);
  const customOrderStatuses = Object.keys(orderQuality.statuses).filter(
    (status) => !['completed', 'cancelled', 'failed', 'processing', 'on-hold'].includes(status),
  );

  return {
    schemaVersion: 1,
    mode: 'dry_run_no_mutation',
    snapshot: {
      sourceOrigin: verified.sourceOrigin,
      capturedAt: verified.capturedAt,
      completedAt: verified.completedAt,
      counts: Object.fromEntries(
        Object.entries(verified.files).map(([kind, file]) => [kind, file.count]),
      ),
    },
    targetCurrentState: target.counts,
    catalogCrosswalk: {
      stableLegacySkuMappings: targetLegacyRows.length,
      missingCurrentSimpleProducts,
      staleTargetLegacyProducts,
      variableParentCandidates,
      sourceVariationsNeedingSkuMapping: verified.files.variations?.count ?? 0,
      automaticTitleMatchingUsed: false,
    },
    customerQuality,
    orderQuality,
    sourceReferenceIssues: manifest.reconciliation?.references ?? {},
    gatesBeforeApply: {
      customerDuplicateMobileGroupsRequireResolution:
        customerQuality.duplicateNormalizedMobileGroups,
      variableParentMappingsRequireApproval: variableParentCandidates.filter(
        (item) => item.candidateCount > 0 && !item.approvedMapping,
      ).length,
      variableParentsWithoutUniqueCandidate: variableParentCandidates.filter(
        (item) => item.candidateCount !== 1,
      ).length,
      customOrderStatusesRequireMapping: customOrderStatuses,
      targetOrderImportIsEmpty: Number(target.counts.orders) === 0,
    },
  };
}

export async function run() {
  const snapshot = arg('--snapshot');
  if (!snapshot) throw new Error('--snapshot is required.');
  loadEnvFile(arg('--env-file'));
  const databaseUrl = process.env.DARO_MIGRATION_DB_URL;
  if (!databaseUrl) throw new Error('DARO_MIGRATION_DB_URL is required.');
  const report = await buildTargetDryRun({ snapshotDirectory: snapshot, databaseUrl });
  const reportPath = arg('--report');
  if (reportPath) {
    const output = resolve(reportPath);
    await fsp.mkdir(resolve(output, '..'), { recursive: true });
    await fsp.writeFile(output, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run().catch((error) => {
    process.stderr.write(String(error instanceof Error ? error.message : error) + '\n');
    process.exitCode = 1;
  });
}
