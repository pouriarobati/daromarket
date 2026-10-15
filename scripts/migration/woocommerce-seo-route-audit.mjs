import { createRequire } from 'node:module';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildStagingPlan } from './woocommerce-stage-import.mjs';
import { assertIgnoredOutputDirectory } from './woocommerce-reconciliation-evidence.mjs';

function arg(flag) {
  const index = process.argv.indexOf(flag);
  return index < 0 ? undefined : process.argv[index + 1];
}
export function canonicalRoute(path) {
  if (
    typeof path !== 'string' ||
    !path.startsWith('/') ||
    path.startsWith('//') ||
    /[?#\u0000-\u001f]/.test(path)
  )
    throw new Error('Unsafe route path');
  let decoded;
  try {
    decoded = decodeURI(path);
  } catch {
    throw new Error('Invalid percent encoding in route path');
  }
  if (
    decoded.includes('\\') ||
    decoded.split('/').some((segment) => segment === '.' || segment === '..')
  )
    throw new Error('Unsafe route segment');
  const normalized = decoded.normalize('NFC').replace(/\/+$/, '');
  return normalized ? normalized + '/' : '/';
}
export function publicWooPath(permalink) {
  if (typeof permalink !== 'string' || !permalink) throw new Error('Missing Woo product permalink');
  const url = new URL(permalink);
  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'daromarket.com' ||
    url.username ||
    url.password ||
    url.port ||
    url.search ||
    url.hash
  )
    throw new Error('Unsafe non-canonical Woo Product permalink');
  return url.pathname;
}
export function prepareRouteAudit(
  plan,
  products,
  stableRows,
  routeRows,
  approvedCandidateEvidence,
) {
  if (products.length !== plan.counts.products) throw new Error('Verified product count mismatch');
  const byProduct = new Map();
  const byTargetPath = new Map();
  for (const row of routeRows) {
    if (byProduct.has(row.product_id)) throw new Error('Duplicate active Product route');
    const targetPath = String(row.original_path);
    const normalized = canonicalRoute(targetPath);
    if (byTargetPath.has(normalized))
      throw new Error('Multiple target Products share a canonical URL');
    byTargetPath.set(normalized, row.product_id);
    byProduct.set(row.product_id, targetPath);
  }
  const stable = new Map();
  for (const row of stableRows) {
    const match = /^LEGACY-WC-(\d+)$/.exec(String(row.code));
    if (!match) continue;
    const id = Number(match[1]);
    if (stable.has(id)) throw new Error('Duplicate legacy SKU source ID');
    stable.set(id, row.product_id);
  }
  const candidateMap = new Map();
  for (const c of approvedCandidateEvidence) {
    if (
      !Number.isSafeInteger(Number(c.sourceProductId)) ||
      c.candidateCount !== 1 ||
      c.approvedMapping !== false ||
      !Array.isArray(c.candidates) ||
      c.candidates.length !== 1 ||
      candidateMap.has(Number(c.sourceProductId))
    )
      throw new Error('Variable candidate evidence invalid');
    candidateMap.set(Number(c.sourceProductId), c.candidates[0].targetProductId);
  }
  const used = new Set();
  const sourceByCanonicalPath = new Map();
  const audit = [];
  for (const product of products) {
    const id = Number(product.id);
    if (!Number.isSafeInteger(id) || id <= 0 || used.has(id))
      throw new Error('Duplicated Product source ID');
    used.add(id);
    const sourcePath = publicWooPath(product.permalink);
    const sourceCanonical = canonicalRoute(sourcePath);
    if (sourceByCanonicalPath.has(sourceCanonical))
      throw new Error('Multiple Woo Products share a canonical source URL');
    sourceByCanonicalPath.set(sourceCanonical, id);
    let targetProductId = null,
      targetPath = null,
      disposition;
    if (product.type === 'simple') {
      targetProductId = stable.get(id) ?? null;
      targetPath = targetProductId ? (byProduct.get(targetProductId) ?? null) : null;
      disposition = !targetProductId
        ? 'missing_source_product_in_target'
        : !targetPath
          ? 'target_product_route_missing'
          : sourceCanonical === canonicalRoute(targetPath)
            ? 'preserve_exact'
            : 'redirect_review_required';
    } else if (product.type === 'variable') {
      targetProductId = candidateMap.get(id) ?? null;
      targetPath = targetProductId ? (byProduct.get(targetProductId) ?? null) : null;
      disposition = 'variable_parent_mapping_unapproved';
    } else throw new Error('Unexpected source Product type');
    audit.push({
      sourceProductId: id,
      sourceStatus: String(product.status ?? ''),
      sourcePath,
      targetProductId,
      targetPath,
      disposition,
      redirectApproved: false,
      evidenceRequired:
        disposition === 'preserve_exact'
          ? null
          : 'merchant_approved_exact_source_to_target_identity',
    });
  }
  if (
    candidateMap.size !==
    audit.filter((x) => x.disposition === 'variable_parent_mapping_unapproved').length
  )
    throw new Error('Missing variable parent candidate evidence');
  audit.sort((a, b) => a.sourceProductId - b.sourceProductId);
  const orphaned = [...stable.keys()].filter((id) => !used.has(id)).sort((a, b) => a - b);
  const counts = {};
  for (const row of audit) counts[row.disposition] = (counts[row.disposition] ?? 0) + 1;
  return {
    schemaVersion: 1,
    sourceSnapshotKey: plan.snapshotKey,
    sourceCapturedAt: plan.capturedAt,
    mode: 'product_url_audit_only_no_redirects_applied',
    sourceProductCount: audit.length,
    counts,
    orphanTargetLegacySkuSourceIds: orphaned,
    audit,
    approvals: {
      ownerSeoSignoff: false,
      trafficBacklinkValueVerified: false,
      customRedirectMapApproved: false,
      redirectsDeployed: false,
      sitemapAndRobotsVerifiedOnProduction: false,
    },
  };
}
export async function readProducts(path) {
  const found = [];
  const lines = createInterface({
    input: createReadStream(path, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  for await (const line of lines) if (line.trim()) found.push(JSON.parse(line));
  return found;
}
async function run() {
  const source = arg('--snapshot'),
    targetEnv = arg('--target-env-file'),
    reportPath = arg('--report'),
    output = arg('--output');
  if (!source || !targetEnv || !reportPath || !output)
    throw new Error('Require --snapshot --target-env-file --report --output');
  const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const out = assertIgnoredOutputDirectory(output, root);
  const plan = await buildStagingPlan(source);
  const evidence = JSON.parse(await readFile(resolve(reportPath), 'utf8'));
  if (
    evidence.snapshot?.capturedAt !== plan.capturedAt ||
    evidence.catalogCrosswalk?.automaticTitleMatchingUsed !== false
  )
    throw new Error('Unverified or mismatched variable parent candidate report');
  const file = await readFile(resolve(targetEnv), 'utf8');
  const matches = file.split(/\r?\n/).filter((x) => x.startsWith('DARO_MIGRATION_DB_URL='));
  if (matches.length !== 1)
    throw new Error('Exactly one local target DB credential source required');
  const url = matches[0]
    .slice(matches[0].indexOf('=') + 1)
    .trim()
    .replace(/^['"]|['"]$/g, '');
  const parsed = new URL(url);
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname) ||
    decodeURIComponent(parsed.pathname.slice(1)) !== 'daromarket'
  )
    throw new Error('Only read-only development baseline inspection permitted');
  const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
  const { Client } = require('pg');
  const client = new Client({ connectionString: url });
  await client.connect();
  let stableRows, routeRows;
  try {
    const schema = (await client.query('SELECT current_database() db')).rows[0];
    if (schema.db !== 'daromarket') throw new Error('Database identity check failed');
    stableRows = (
      await client.query("SELECT code,product_id FROM sku WHERE code LIKE 'LEGACY-WC-%'")
    ).rows;
    routeRows = (
      await client.query(
        "SELECT product_id,original_path FROM route_claim WHERE kind='product' AND status='active'",
      )
    ).rows;
  } finally {
    await client.end();
  }
  const products = await readProducts(resolve(source, 'products.jsonl'));
  const result = prepareRouteAudit(
    plan,
    products,
    stableRows,
    routeRows,
    evidence.catalogCrosswalk.variableParentCandidates,
  );
  await mkdir(resolve(out, '..'), { recursive: true });
  await writeFile(out, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  console.log(
    JSON.stringify({
      mode: result.mode,
      sourceProductCount: result.sourceProductCount,
      counts: result.counts,
      orphanTargetSkuCount: result.orphanTargetLegacySkuSourceIds.length,
      redirectsApplied: 0,
      outputIgnored: true,
    }),
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  run().catch((e) => {
    process.stderr.write(String(e?.message ?? e) + '\n');
    process.exitCode = 1;
  });
