import { mkdir, readFile, writeFile, realpath, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve, relative, sep } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { buildStagingPlan, assertStagingTarget } from './woocommerce-stage-import.mjs';
import { parseStagingUrl } from './woocommerce-archive-apply.mjs';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
function argument(flag) {
  const index = process.argv.indexOf(flag);
  return index < 0 ? undefined : process.argv[index + 1];
}
function integer(value) {
  const converted = Number(value);
  if (!Number.isSafeInteger(converted) || converted < 0)
    throw new Error('Unsafe count or source ID');
  return converted;
}
export function assertIgnoredOutputDirectory(target, allowedRoot = root) {
  const full = resolve(target);
  const ignored = resolve(allowedRoot, '.local');
  const path = relative(ignored, full);
  if (
    !path ||
    path.startsWith('..' + sep) ||
    path === '..' ||
    path.startsWith(sep) ||
    /^[a-z]:/i.test(path)
  )
    throw new Error('Evidence output must be in the ignored .local directory');
  return full;
}
const stableHash = (value) => {
  if (!/^[a-f0-9]{64}$/.test(String(value))) throw new Error('Unsafe snapshot row hash');
  return value;
};
export function normalizeSourceProductPath(value) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  try {
    const url = new URL(value, 'https://daromarket.com');
    if (url.protocol !== 'https:' || url.origin !== 'https://daromarket.com')
      throw new Error('Source permalink outside the approved origin');
    return url.pathname;
  } catch {
    throw new Error('Untrusted or malformed WooCommerce Product permalink');
  }
}
export function prepareEvidence(plan, rows, mappings, variations, statuses) {
  const key = plan.snapshotKey;
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('Invalid snapshot identity');
  if (rows.length !== integer(plan.counts.orders))
    throw new Error('Incomplete order review source');
  const seen = new Set();
  const financial = [],
    shipping = [],
    custom = [];
  for (const r of rows) {
    const id = integer(r.source_order_id);
    if (id === 0 || seen.has(id)) throw new Error('Duplicate source order ID');
    seen.add(id);
    if (r.snapshot_key !== key) throw new Error('Handover row snapshot drift');
    const common = {
      sourceOrderId: id,
      sourceRowSha256: stableHash(r.source_row_sha256),
      originalWooStatus: String(r.source_status),
      originalPaidTimestamp: r.source_paid_at ?? null,
      lastSourceEdit: r.source_modified_at ?? null,
    };
    if (r.requires_payment_evidence)
      financial.push({
        ...common,
        originalTotalIrr: String(r.total_irr),
        pspSettlementEvidenceRef: null,
        verifiedCapturedIrr: null,
        pspRefundOrChargebackEvidenceRef: null,
        verifiedRefundedIrr: null,
        operatorDecision: null,
        verifiedAt: null,
      });
    if (r.requires_fulfillment_evidence)
      shipping.push({
        ...common,
        carrierEvidenceRef: null,
        carrierTrackingRef: null,
        carrierCurrentStatus: null,
        lastCarrierEventAt: null,
        currentFulfillmentOwner: null,
        operatorDecision: null,
        verifiedAt: null,
      });
    if (r.requires_status_approval)
      custom.push({
        ...common,
        wooBusinessStatusLabel: null,
        mappedTargetOrderStatus: null,
        mappedTargetFulfillmentStatus: null,
        approvedBy: null,
        approvedAt: null,
      });
  }
  for (const section of [financial, shipping, custom])
    section.sort((a, b) => a.sourceOrderId - b.sourceOrderId);
  const catalog = {
    simpleMissing: [],
    variableParents: [],
    variants: [],
  };
  const uniqueCatalog = new Set();
  for (const row of mappings) {
    if (row.snapshot_key !== key) throw new Error('Catalog snapshot drift');
    const id = integer(row.source_id),
      kind = String(row.source_kind);
    const tag = kind + ':' + id;
    if (uniqueCatalog.has(tag)) throw new Error('Duplicate catalog ID');
    uniqueCatalog.add(tag);
    if (kind === 'simple' && row.mapping_state === 'needs_catalog_creation')
      catalog.simpleMissing.push({
        sourceProductId: id,
        stageDraftOnly: true,
        sourceRowSha256: stableHash(row.row_sha256),
      });
    if (kind === 'variable' && row.mapping_state === 'variable_candidate_pending')
      catalog.variableParents.push({
        sourceProductId: id,
        candidateTargetProductId: row.candidate_target_product_id,
        sourceRowSha256: stableHash(row.row_sha256),
        sourcePath: normalizeSourceProductPath(row.source_path),
        targetPath: null,
        stableIdentityApproved: false,
        manualReviewer: null,
        approvalEvidenceRef: null,
      });
    if (kind === 'variation' && row.mapping_state === 'variation_pending') {
      const variation = variations.get(id);
      if (!variation || variation.parentId !== integer(row.source_parent_id))
        throw new Error('Variation-parent source mismatch');
      const attributes = variation.attributes;
      if (
        !Array.isArray(attributes) ||
        attributes.length === 0 ||
        !attributes.every(
          (x) => typeof x?.name === 'string' && typeof x?.option === 'string' && x.name && x.option,
        )
      )
        throw new Error('Unusable Variation option evidence');
      catalog.variants.push({
        sourceVariationId: id,
        sourceParentId: variation.parentId,
        sourceRowSha256: stableHash(row.row_sha256),
        attributes: attributes.map((x) => ({ name: x.name, option: x.option })),
        proposedTargetSkuId: null,
        exactVariantSignatureApproved: false,
        manualReviewer: null,
        approvalEvidenceRef: null,
      });
    }
  }
  for (const array of Object.values(catalog))
    array.sort(
      (a, b) =>
        (a.sourceProductId ?? a.sourceVariationId) - (b.sourceProductId ?? b.sourceVariationId),
    );
  const sourceStatusHistogram = new Map(statuses.map((s) => [String(s.status), integer(s.count)]));
  if ([...sourceStatusHistogram.values()].reduce((a, b) => a + b, 0) !== plan.counts.orders)
    throw new Error('Order-status histogram count mismatch');
  const flagged = {
    financial: financial.length,
    shipping: shipping.length,
    customStatuses: custom.length,
    simpleMissing: catalog.simpleMissing.length,
    variableParents: catalog.variableParents.length,
    variations: catalog.variants.length,
  };
  return {
    schemaVersion: 1,
    mode: 'operator_review_evidence_only',
    sourceSnapshotKey: key,
    sourceCapturedAt: plan.capturedAt,
    metadata: {
      orderCount: rows.length,
      sourceStatusHistogram: Object.fromEntries(sourceStatusHistogram),
      flagged,
    },
    limitations: {
      externalPspVerified: false,
      liveCarrierVerified: false,
      sourceFreezeVerified: false,
      variableMappingApproved: false,
      customerIdentityVerified: false,
      operationalTakeoverAuthorized: false,
    },
    financial,
    shipping,
    customStatuses: custom,
    catalog,
  };
}
export async function createEvidenceFromStage(client, plan) {
  const database = (await client.query('SELECT current_database() db')).rows[0].db;
  assertStagingTarget(database, database);
  const snapshots = (
    await client.query(
      'SELECT source_origin,captured_at,load_state,expected_counts FROM legacy_woo.snapshot WHERE snapshot_key=$1',
      [plan.snapshotKey],
    )
  ).rows;
  if (
    snapshots.length !== 1 ||
    snapshots[0].load_state !== 'complete' ||
    snapshots[0].source_origin !== plan.sourceOrigin ||
    new Date(snapshots[0].captured_at).toISOString() !== plan.capturedAt ||
    integer(snapshots[0].expected_counts.orders) !== plan.counts.orders
  )
    throw new Error('Matching complete archival snapshot required');
  const handover = (
    await client.query(
      'SELECT q.snapshot_key,q.source_order_id,q.source_row_sha256,q.source_status,' +
        'q.source_modified_at,q.requires_payment_evidence,q.requires_fulfillment_evidence,' +
        'q.requires_status_approval,o.source_paid_at,o.total_irr::text ' +
        'FROM legacy_woo.handover_queue q JOIN legacy_woo.order_revision o ' +
        'ON o.snapshot_key=q.snapshot_key AND o.source_order_id=q.source_order_id ' +
        "WHERE q.snapshot_key=$1 AND q.reviewed_state='pending' AND q.operational_owner='woocommerce' " +
        'ORDER BY q.source_order_id',
      [plan.snapshotKey],
    )
  ).rows;
  const maps = (
    await client.query(
      'SELECT c.snapshot_key,c.source_id,c.source_parent_id,c.source_kind,c.mapping_state,' +
        "c.candidate_target_product_id,r.row_sha256,r.source_payload->>'permalink' source_path " +
        'FROM woo_legacy_stage.catalog_crosswalk_rehearsal c ' +
        'JOIN woo_legacy_stage.source_record r ON r.snapshot_key=c.snapshot_key ' +
        'AND r.source_id=c.source_id ' +
        "AND r.resource_kind=(CASE WHEN c.source_kind='variation' THEN 'variations' ELSE 'products' END) " +
        "WHERE c.snapshot_key=$1 AND c.mapping_state<>'proven_legacy_sku' " +
        'ORDER BY c.source_kind,c.source_id',
      [plan.snapshotKey],
    )
  ).rows;
  const variationRows = (
    await client.query(
      "SELECT source_id,source_parent_id,source_payload->'attributes' attributes " +
        "FROM woo_legacy_stage.source_record WHERE snapshot_key=$1 AND resource_kind='variations'",
      [plan.snapshotKey],
    )
  ).rows;
  const variations = new Map(
    variationRows.map((r) => [
      integer(r.source_id),
      {
        parentId: integer(r.source_parent_id),
        attributes: r.attributes,
      },
    ]),
  );
  const statuses = (
    await client.query(
      'SELECT source_status status,count(*)::int count FROM legacy_woo.order_revision ' +
        'WHERE snapshot_key=$1 GROUP BY source_status ORDER BY source_status',
      [plan.snapshotKey],
    )
  ).rows;
  return prepareEvidence(plan, handover, maps, variations, statuses);
}
export async function writeEvidencePackets(report, outputDirectory, allowedRoot = root) {
  const dir = assertIgnoredOutputDirectory(outputDirectory, allowedRoot);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const actual = await realpath(dir);
  if (actual !== dir) throw new Error('Evidence destination cannot traverse directory symlinks');
  const files = {
    'overview.json': {
      schemaVersion: report.schemaVersion,
      mode: report.mode,
      sourceSnapshotKey: report.sourceSnapshotKey,
      sourceCapturedAt: report.sourceCapturedAt,
      metadata: report.metadata,
      limitations: report.limitations,
    },
    'psp-reconciliation.json': report.financial,
    'carrier-reconciliation.json': report.shipping,
    'custom-order-statuses.json': report.customStatuses,
    'catalog-crosswalk-review.json': report.catalog,
  };
  for (const name of Object.keys(files)) {
    try {
      await stat(resolve(dir, name));
      throw new Error('Evidence file already exists; never overwrite operator decisions: ' + name);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }
  for (const [name, data] of Object.entries(files)) {
    await writeFile(resolve(dir, name), JSON.stringify(data, null, 2) + '\n', {
      encoding: 'utf8',
      mode: 0o600,
      flag: 'wx',
    });
  }
  return {
    directory: dir,
    files: Object.keys(files),
    counts: report.metadata.flagged,
    pspVerified: false,
    carrierVerified: false,
    cutoverApproved: false,
  };
}
async function run() {
  const snapshot = argument('--snapshot'),
    environment = argument('--env-file'),
    out = argument('--output-dir');
  if (!snapshot || !environment || !out)
    throw new Error('Require --snapshot --env-file --output-dir');
  const plan = await buildStagingPlan(snapshot);
  const url = parseStagingUrl(await readFile(resolve(environment), 'utf8'));
  const db = decodeURIComponent(new URL(url).pathname.slice(1));
  assertStagingTarget(db, argument('--confirm-db'));
  assertIgnoredOutputDirectory(out);
  const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
  const { Client } = require('pg');
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const report = await createEvidenceFromStage(client, plan);
    const result = await writeEvidencePackets(report, out);
    process.stdout.write(
      JSON.stringify({
        mode: report.mode,
        files: result.files,
        counts: result.counts,
        externalVerificationPerformed: false,
        operationalApplyAllowed: false,
      }) + '\n',
    );
  } finally {
    await client.end();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  run().catch((e) => {
    process.stderr.write(String(e?.message ?? e) + '\n');
    process.exitCode = 1;
  });
