import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { assertStagingTarget, buildStagingPlan } from './woocommerce-stage-import.mjs';
const resourceKinds = ['simple', 'variable', 'variation'];
function arg(name) {
  const i = process.argv.indexOf(name);
  return i < 0 ? undefined : process.argv[i + 1];
}
function getEnv(text, key) {
  const line = text.split(/\r?\n/).find((s) => s.startsWith(key + '='));
  if (!line) throw new Error('Missing key ' + key);
  return line
    .slice(line.indexOf('=') + 1)
    .trim()
    .replace(/^['"]|['"]$/g, '');
}
export function candidateForSource(source, stable, variableCandidates) {
  const id = Number(source.source_id);
  const type = source.resource_kind === 'variations' ? 'variation' : String(source.type);
  if (!resourceKinds.includes(type)) throw new Error('Unexpected catalog kind');
  if (type === 'simple') {
    const direct = stable.get(id);
    if (direct)
      return {
        sourceKind: type,
        sourceId: id,
        parentId: null,
        targetProductId: direct.product_id,
        targetSkuId: direct.sku_id,
        candidateId: null,
        state: 'proven_legacy_sku',
        approved: true,
      };
    return {
      sourceKind: type,
      sourceId: id,
      parentId: null,
      targetProductId: null,
      targetSkuId: null,
      candidateId: null,
      state: 'needs_catalog_creation',
      approved: false,
    };
  }
  if (type === 'variable') {
    const candidate = variableCandidates.get(id);
    if (!candidate || candidate.candidateCount !== 1 || candidate.approvedMapping)
      throw new Error('Variable parent candidate evidence invalid or already approved');
    return {
      sourceKind: type,
      sourceId: id,
      parentId: null,
      targetProductId: null,
      targetSkuId: null,
      candidateId: candidate.candidates[0].targetProductId,
      state: 'variable_candidate_pending',
      approved: false,
    };
  }
  return {
    sourceKind: type,
    sourceId: id,
    parentId: Number(source.source_parent_id),
    targetProductId: null,
    targetSkuId: null,
    candidateId: null,
    state: 'variation_pending',
    approved: false,
  };
}

const DDL =
  "\nCREATE TABLE IF NOT EXISTS woo_legacy_stage.catalog_crosswalk_rehearsal (\n snapshot_key char(64) NOT NULL REFERENCES woo_legacy_stage.source_snapshot(snapshot_key),\n source_kind text NOT NULL CHECK(source_kind IN ('simple','variable','variation')),\n source_id bigint NOT NULL CHECK(source_id>0),\n source_parent_id bigint,\n target_product_id uuid,\n target_sku_id uuid,\n candidate_target_product_id uuid,\n mapping_state text NOT NULL CHECK(mapping_state IN (\n  'proven_legacy_sku','needs_catalog_creation','variable_candidate_pending','variation_pending')),\n is_approved boolean NOT NULL DEFAULT false,\n PRIMARY KEY(snapshot_key,source_kind,source_id),\n CHECK((mapping_state='proven_legacy_sku')=is_approved),\n CHECK(mapping_state<>'proven_legacy_sku' OR\n (source_kind='simple' AND target_product_id IS NOT NULL AND target_sku_id IS NOT NULL)),\n CHECK(mapping_state<>'variable_candidate_pending' OR\n (source_kind='variable' AND candidate_target_product_id IS NOT NULL))\n);\n";

export async function runCrosswalk({ stage, target, plan, dryRun }) {
  const actualDb = (await stage.query('SELECT current_database() AS db')).rows[0].db;
  assertStagingTarget(actualDb, actualDb);
  if (
    dryRun.snapshot?.capturedAt !== plan.capturedAt ||
    dryRun.catalogCrosswalk?.automaticTitleMatchingUsed !== false
  )
    throw new Error('Crosswalk evidence does not match snapshot');
  const stableRows = (
    await target.query(
      "SELECT p.id product_id,s.id sku_id,s.code FROM sku s JOIN product p ON p.id=s.product_id WHERE s.code LIKE 'LEGACY-WC-%'",
    )
  ).rows;
  const stable = new Map();
  for (const row of stableRows) {
    const m = /^LEGACY-WC-(\d+)$/.exec(row.code);
    if (!m) continue;
    const id = Number(m[1]);
    if (stable.has(id)) throw new Error('Duplicate target stable legacy SKU');
    stable.set(id, row);
  }
  const variableCandidates = new Map(
    dryRun.catalogCrosswalk.variableParentCandidates.map((x) => [Number(x.sourceProductId), x]),
  );
  const corpus = (
    await stage.query(
      "SELECT resource_kind,source_id,source_parent_id,source_payload->>'type' type " +
        "FROM woo_legacy_stage.source_record WHERE snapshot_key=$1 AND resource_kind IN ('products','variations') " +
        'ORDER BY resource_kind,source_id',
      [plan.snapshotKey],
    )
  ).rows;
  const proposals = corpus.map((row) => candidateForSource(row, stable, variableCandidates));
  if (proposals.length !== plan.counts.products + plan.counts.variations)
    throw new Error('Missing source catalog rows in staging');
  await stage.query(DDL);
  for (let start = 0; start < proposals.length; start += 50) {
    const slice = proposals.slice(start, start + 50);
    const values = [],
      placeholders = [];
    for (const x of slice) {
      const i = values.length;
      values.push(
        plan.snapshotKey,
        x.sourceKind,
        x.sourceId,
        x.parentId,
        x.targetProductId,
        x.targetSkuId,
        x.candidateId,
        x.state,
        x.approved,
      );
      placeholders.push(
        '(' + Array.from({ length: 9 }, (_, j) => '$' + (i + j + 1)).join(',') + ')',
      );
    }
    await stage.query('BEGIN');
    try {
      await stage.query(
        'INSERT INTO woo_legacy_stage.catalog_crosswalk_rehearsal ' +
          '(snapshot_key,source_kind,source_id,source_parent_id,target_product_id,target_sku_id,' +
          'candidate_target_product_id,mapping_state,is_approved) VALUES ' +
          placeholders.join(',') +
          ' ON CONFLICT DO NOTHING',
        values,
      );
      await stage.query('COMMIT');
    } catch (e) {
      await stage.query('ROLLBACK');
      throw e;
    }
  }
  const actual = (
    await stage.query(
      'SELECT source_kind,source_id,source_parent_id,target_product_id,target_sku_id,' +
        'candidate_target_product_id,mapping_state,is_approved ' +
        'FROM woo_legacy_stage.catalog_crosswalk_rehearsal WHERE snapshot_key=$1',
      [plan.snapshotKey],
    )
  ).rows;
  if (actual.length !== proposals.length) throw new Error('Crosswalk row count mismatch');
  const keys = (x) => x.sourceKind + ':' + x.sourceId;
  const proposalMap = new Map(proposals.map((x) => [keys(x), x]));
  for (const row of actual) {
    const expected = proposalMap.get(row.source_kind + ':' + row.source_id);
    if (
      !expected ||
      expected.state !== row.mapping_state ||
      expected.approved !== row.is_approved ||
      String(expected.targetProductId ?? '') !== String(row.target_product_id ?? '') ||
      String(expected.targetSkuId ?? '') !== String(row.target_sku_id ?? '') ||
      String(expected.candidateId ?? '') !== String(row.candidate_target_product_id ?? '')
    )
      throw new Error('Crosswalk drift: target catalog may have changed');
  }
  const counts = Object.fromEntries(
    [
      'proven_legacy_sku',
      'needs_catalog_creation',
      'variable_candidate_pending',
      'variation_pending',
    ].map((s) => [s, proposals.filter((x) => x.state === s).length]),
  );
  const missingSourceIds = new Set(
    proposals.filter((x) => x.sourceKind === 'simple' && x.approved).map((x) => x.sourceId),
  );
  const orphaned = stableRows
    .filter((row) => {
      const m = /^LEGACY-WC-(\d+)$/.exec(row.code);
      return m && !missingSourceIds.has(Number(m[1]));
    })
    .map((x) => Number(x.code.slice('LEGACY-WC-'.length)));
  return {
    mode: 'catalog_crosswalk_rehearsal_only',
    counts,
    staleLegacySkuSourceIds: orphaned,
    operationalApplyAuthorized: false,
  };
}
async function run() {
  const snapshot = arg('--snapshot'),
    envFile = arg('--env-file'),
    targetEnv = arg('--target-env-file'),
    reportPath = arg('--report');
  if (!snapshot || !envFile || !targetEnv || !reportPath)
    throw new Error('Missing required arguments');
  const plan = await buildStagingPlan(snapshot);
  const report = JSON.parse(await readFile(resolve(reportPath), 'utf8'));
  const stageUrl = getEnv(await readFile(resolve(envFile), 'utf8'), 'DARO_WC_STAGING_DB_URL');
  const targetUrl = getEnv(await readFile(resolve(targetEnv), 'utf8'), 'DARO_MIGRATION_DB_URL');
  const name = decodeURIComponent(new URL(stageUrl).pathname.slice(1));
  assertStagingTarget(name, arg('--confirm-db'));
  const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
  const { Client } = require('pg');
  const stage = new Client({ connectionString: stageUrl });
  const target = new Client({ connectionString: targetUrl });
  await stage.connect();
  await target.connect();
  try {
    console.log(
      JSON.stringify(await runCrosswalk({ stage, target, plan, dryRun: report }), null, 2),
    );
  } finally {
    await stage.end();
    await target.end();
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  run().catch((e) => {
    process.stderr.write(String(e?.message ?? e) + '\n');
    process.exitCode = 1;
  });
