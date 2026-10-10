import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { verifyWooCommerceSnapshot } from './woocommerce-verify-snapshot.mjs';

const RESOURCES = Object.freeze([
  'categories',
  'products',
  'variations',
  'customers',
  'orders',
  'reviews',
]);
const PAGE_SIZE = 75;

function arg(name) {
  const index = process.argv.indexOf(name);
  return index < 0 ? undefined : process.argv[index + 1];
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function loadEnvFile(content) {
  for (const raw of content.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const position = line.indexOf('=');
    if (position < 1) throw new Error('Invalid environment line');
    const key = line.slice(0, position).trim();
    if (key !== 'DARO_WC_STAGING_DB_URL') continue;
    let value = line.slice(position + 1).trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    process.env[key] = value;
  }
}

export function assertStagingTarget(databaseName, confirmation) {
  if (typeof databaseName !== 'string' || !/^[a-z][a-z0-9_-]{4,62}$/i.test(databaseName))
    throw new Error('Unsafe database name');
  if (!/(?:^|[_-])(staging|test)(?:$|[_-])/.test(databaseName.toLowerCase()))
    throw new Error('Refusing to write outside a named staging/test database');
  if (confirmation !== databaseName)
    throw new Error('Explicit --confirm-db must exactly match staging database name');
  return databaseName;
}

export function snapshotKey(manifest) {
  if (manifest.sourceOrigin !== 'https://daromarket.com')
    throw new Error('Unexpected WooCommerce source origin');
  if (!RESOURCES.every((kind) => manifest.include?.includes(kind)))
    throw new Error('Only complete snapshots are supported for staging');
  if (manifest.include.length !== RESOURCES.length)
    throw new Error('Unexpected snapshot resources');
  const proof = {
    sourceOrigin: manifest.sourceOrigin,
    capturedAt: manifest.capturedAt,
    resources: RESOURCES.map((kind) => ({
      kind,
      count: manifest.files?.[kind]?.count,
      sha256: manifest.files?.[kind]?.sha256,
    })),
  };
  for (const file of proof.resources)
    if (
      !Number.isSafeInteger(file.count) ||
      file.count < 0 ||
      !/^[a-f0-9]{64}$/.test(file.sha256 ?? '')
    )
      throw new Error('Incomplete snapshot proof: ' + file.kind);
  return sha256(JSON.stringify(proof));
}

export async function buildStagingPlan(snapshotDirectory) {
  const verified = await verifyWooCommerceSnapshot(snapshotDirectory);
  const manifest = JSON.parse(await readFile(resolve(snapshotDirectory, 'manifest.json'), 'utf8'));
  const key = snapshotKey(manifest);
  return {
    snapshotKey: key,
    snapshotDirectory: resolve(snapshotDirectory),
    sourceOrigin: verified.sourceOrigin,
    capturedAt: verified.capturedAt,
    completedAt: verified.completedAt,
    counts: Object.fromEntries(RESOURCES.map((kind) => [kind, verified.files[kind].count])),
    sourceStatuses: verified.orderStatuses,
    mode: 'plan_only',
  };
}

const CREATE_STAGE = [
  'CREATE SCHEMA IF NOT EXISTS woo_legacy_stage;',
  'CREATE TABLE IF NOT EXISTS woo_legacy_stage.source_snapshot (',
  " snapshot_key char(64) PRIMARY KEY CHECK(snapshot_key ~ '^[a-f0-9]{64}$'),",
  " source_origin text NOT NULL CHECK(source_origin='https://daromarket.com'),",
  ' captured_at timestamptz NOT NULL, completed_at timestamptz NOT NULL,',
  " expected_counts jsonb NOT NULL CHECK(jsonb_typeof(expected_counts)='object'),",
  " load_state text NOT NULL DEFAULT 'loading' CHECK(load_state IN ('loading','complete')),",
  ' created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz',
  ');',
  'CREATE TABLE IF NOT EXISTS woo_legacy_stage.source_record (',
  ' snapshot_key char(64) NOT NULL REFERENCES woo_legacy_stage.source_snapshot(snapshot_key),',
  ' resource_kind text NOT NULL CHECK(resource_kind IN',
  " ('categories','products','variations','customers','orders','reviews')),",
  ' source_id bigint NOT NULL CHECK(source_id>0), source_parent_id bigint CHECK(source_parent_id>0),',
  " source_status text, row_sha256 char(64) NOT NULL CHECK(row_sha256 ~ '^[a-f0-9]{64}$'),",
  " source_payload jsonb NOT NULL CHECK(jsonb_typeof(source_payload)='object'),",
  ' staged_at timestamptz NOT NULL DEFAULT now(),',
  ' PRIMARY KEY(snapshot_key,resource_kind,source_id)',
  ');',
  'CREATE INDEX IF NOT EXISTS source_record_kind_status',
  ' ON woo_legacy_stage.source_record(snapshot_key,resource_kind,source_status);',
].join('\n');

export function toStagingRecord(kind, line) {
  if (!RESOURCES.includes(kind)) throw new Error('Unsupported snapshot resource');
  const value = JSON.parse(line);
  if (!Number.isSafeInteger(value?.id) || value.id <= 0)
    throw new Error('Invalid source id in ' + kind);
  const parent = kind === 'variations' ? value.parent_id : null;
  if (kind === 'variations' && (!Number.isSafeInteger(parent) || parent <= 0))
    throw new Error('Invalid variation parent id');
  return {
    id: value.id,
    parent,
    status: typeof value.status === 'string' ? value.status : null,
    rowHash: sha256(line),
    payload: line,
  };
}

async function stageBatch(client, snapshot, kind, rows) {
  if (!rows.length) return;
  const placeholders = [];
  const parameters = [];
  for (const row of rows) {
    const start = parameters.length;
    parameters.push(snapshot, kind, row.id, row.parent, row.status, row.rowHash, row.payload);
    placeholders.push(
      '(' +
        Array.from({ length: 6 }, (_, i) => '$' + (start + i + 1))
          .concat('$' + (start + 7) + '::jsonb')
          .join(',') +
        ')',
    );
  }
  const sql = [
    'INSERT INTO woo_legacy_stage.source_record',
    '(snapshot_key,resource_kind,source_id,source_parent_id,source_status,row_sha256,source_payload)',
    'VALUES ' + placeholders.join(','),
    'ON CONFLICT (snapshot_key,resource_kind,source_id) DO NOTHING',
  ].join('\n');
  await client.query('BEGIN');
  try {
    await client.query(sql, parameters);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

export async function stageToDatabase({ client, plan }) {
  await client.query(CREATE_STAGE);
  const existing = await client.query(
    'SELECT expected_counts,captured_at,load_state FROM woo_legacy_stage.source_snapshot WHERE snapshot_key=$1',
    [plan.snapshotKey],
  );
  if (existing.rowCount) {
    const entry = existing.rows[0];
    if (
      Object.keys(entry.expected_counts).length !== RESOURCES.length ||
      RESOURCES.some((kind) => Number(entry.expected_counts[kind]) !== plan.counts[kind]) ||
      new Date(entry.captured_at).toISOString() !== plan.capturedAt
    )
      throw new Error('Existing snapshot metadata differs; refusing overwrite');
    if (entry.load_state === 'complete') {
      const result = await client.query(
        'SELECT resource_kind,count(*)::int AS n FROM woo_legacy_stage.source_record ' +
          'WHERE snapshot_key=$1 GROUP BY resource_kind',
        [plan.snapshotKey],
      );
      const actual = new Map(result.rows.map((row) => [row.resource_kind, Number(row.n)]));
      if (
        actual.size !== RESOURCES.length ||
        RESOURCES.some((kind) => actual.get(kind) !== plan.counts[kind])
      )
        throw new Error('Completed staging snapshot has inconsistent resource counts');
      return { ...plan, mode: 'stage_complete_no_commerce_mutation', alreadyComplete: true };
    }
  } else {
    await client.query(
      'INSERT INTO woo_legacy_stage.source_snapshot ' +
        '(snapshot_key,source_origin,captured_at,completed_at,expected_counts) ' +
        'VALUES ($1,$2,$3,$4,$5::jsonb)',
      [
        plan.snapshotKey,
        plan.sourceOrigin,
        plan.capturedAt,
        plan.completedAt,
        JSON.stringify(plan.counts),
      ],
    );
  }

  for (const kind of RESOURCES) {
    const input = createInterface({
      input: createReadStream(resolve(plan.snapshotDirectory, kind + '.jsonl'), {
        encoding: 'utf8',
      }),
      crlfDelay: Infinity,
    });
    let rows = [];
    let processed = 0;
    for await (const line of input) {
      if (!line) continue;
      rows.push(toStagingRecord(kind, line));
      processed++;
      if (rows.length >= PAGE_SIZE) {
        await stageBatch(client, plan.snapshotKey, kind, rows);
        rows = [];
      }
    }
    await stageBatch(client, plan.snapshotKey, kind, rows);
    if (processed !== plan.counts[kind])
      throw new Error('Source row count changed during stage: ' + kind);
    const result = await client.query(
      'SELECT count(*)::int AS n FROM woo_legacy_stage.source_record ' +
        'WHERE snapshot_key=$1 AND resource_kind=$2',
      [plan.snapshotKey, kind],
    );
    if (result.rows[0].n !== plan.counts[kind])
      throw new Error('Staging reconciliation failed for ' + kind);
    process.stdout.write(kind + ': ' + processed + ' records verified\n');
  }
  await client.query(
    "UPDATE woo_legacy_stage.source_snapshot SET load_state='complete',finished_at=now() " +
      "WHERE snapshot_key=$1 AND load_state='loading'",
    [plan.snapshotKey],
  );
  return { ...plan, mode: 'stage_complete_no_commerce_mutation' };
}

async function run() {
  const snapshot = arg('--snapshot');
  if (!snapshot) throw new Error('--snapshot is required');
  const plan = await buildStagingPlan(snapshot);
  if (!process.argv.includes('--apply')) {
    process.stdout.write(JSON.stringify(plan, null, 2) + '\n');
    return;
  }
  if (arg('--env-file')) loadEnvFile(await readFile(resolve(arg('--env-file')), 'utf8'));
  const dbUrl = process.env.DARO_WC_STAGING_DB_URL;
  if (!dbUrl) throw new Error('DARO_WC_STAGING_DB_URL required (not runtime DB)');
  let databaseName;
  try {
    databaseName = decodeURIComponent(new URL(dbUrl).pathname.slice(1));
  } catch {
    throw new Error('Invalid staging database URL');
  }
  assertStagingTarget(databaseName, arg('--confirm-db'));
  const require = createRequire(new URL('../../apps/api/package.json', import.meta.url));
  const { Client } = require('pg');
  const client = new Client({ connectionString: dbUrl, application_name: 'woo_legacy_stage' });
  await client.connect();
  try {
    const identity = await client.query('SELECT current_database() AS db');
    assertStagingTarget(identity.rows[0].db, arg('--confirm-db'));
    const output = await stageToDatabase({ client, plan });
    process.stdout.write(
      JSON.stringify({
        mode: output.mode,
        snapshotKey: output.snapshotKey,
        counts: output.counts,
        alreadyComplete: output.alreadyComplete ?? false,
      }) + '\n',
    );
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run().catch((error) => {
    process.stderr.write((error instanceof Error ? error.message : String(error)) + '\n');
    process.exitCode = 1;
  });
}
