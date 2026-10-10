import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import {
  assertStagingTarget,
  buildStagingPlan,
  snapshotKey,
  toStagingRecord,
} from './woocommerce-stage-import.mjs';

const resources = ['categories', 'products', 'variations', 'customers', 'orders', 'reviews'];
const digest = (text) => createHash('sha256').update(text).digest('hex');

function mockManifest() {
  return {
    schemaVersion: 2,
    sourceKind: 'legacy_woocommerce',
    sourceOrigin: 'https://daromarket.com',
    capturedAt: '2026-10-09T19:03:13.807Z',
    completedAt: '2026-10-09T19:51:39.612Z',
    mode: 'read_only_snapshot',
    include: [...resources],
    files: Object.fromEntries(
      resources.map((kind) => [
        kind,
        { file: kind + '.jsonl', count: 1, bytes: 1, sha256: 'a'.repeat(64) },
      ]),
    ),
  };
}

test('explicit named staging target guard rejects accidental production writes', () => {
  assert.equal(
    assertStagingTarget('daromarket_staging', 'daromarket_staging'),
    'daromarket_staging',
  );
  assert.equal(assertStagingTarget('wc-migration-test', 'wc-migration-test'), 'wc-migration-test');
  for (const value of ['daromarket', 'production', 'postgres', 'daromarket_stage', ''])
    assert.throws(() => assertStagingTarget(value, value));
  assert.throws(() => assertStagingTarget('daromarket_staging', 'daromarket'));
  assert.throws(() => assertStagingTarget('daromarket_staging', undefined));
});

test('snapshot identity binds source cutoff, counts and SHA-256, not credentials', () => {
  const manifest = mockManifest();
  const first = snapshotKey(manifest);
  assert.match(first, /^[a-f0-9]{64}$/);
  manifest.capturedAt = '2026-10-10T00:00:00.000Z';
  assert.notEqual(snapshotKey(manifest), first);
  manifest.capturedAt = '2026-10-09T19:03:13.807Z';
  manifest.files.orders.sha256 = 'b'.repeat(64);
  assert.notEqual(snapshotKey(manifest), first);
  manifest.include = manifest.include.filter((kind) => kind !== 'customers');
  assert.throws(() => snapshotKey(manifest), /complete snapshots/);
  manifest.include.push('customers');
  manifest.sourceOrigin = 'https://other.test';
  assert.throws(() => snapshotKey(manifest), /source origin/);
});

test('staging row persists exact source JSON and does not normalize unverified identity', () => {
  const raw = JSON.stringify({
    id: 101,
    email: 'legacy@example.test',
    billing: { phone: '09121234567' },
    meta_data: [{ key: 'test', value: 'not-verified' }],
  });
  const record = toStagingRecord('customers', raw);
  assert.equal(record.id, 101);
  assert.equal(record.parent, null);
  assert.equal(record.status, null);
  assert.equal(record.rowHash, digest(raw));
  assert.equal(record.payload, raw);
  assert.deepEqual(JSON.parse(record.payload).billing, { phone: '09121234567' });
  assert.throws(() => toStagingRecord('customers', '{"id":0}'), /Invalid source id/);
  assert.throws(() => toStagingRecord('variations', '{"id":3,"parent_id":0}'), /parent id/);
  assert.equal(toStagingRecord('variations', '{"id":3,"parent_id":9}').parent, 9);
});

test('plan independently verifies all six hashed files and rejects source mutation', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'daro-wc-stage-plan-'));
  try {
    const manifest = mockManifest();
    const counts = {};
    for (const kind of resources) {
      const row = kind === 'variations' ? { id: 42, parent_id: 5 } : { id: 42 };
      const content = JSON.stringify(row) + '\n';
      await fs.writeFile(join(dir, kind + '.jsonl'), content);
      manifest.files[kind] = {
        file: kind + '.jsonl',
        count: 1,
        bytes: Buffer.byteLength(content),
        sha256: digest(content),
      };
      counts[kind] = 1;
    }
    manifest.reconciliation = { counts, distributions: { orderStatuses: { processing: 1 } } };
    await fs.writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest));
    const plan = await buildStagingPlan(dir);
    assert.equal(plan.mode, 'plan_only');
    assert.deepEqual(plan.counts, counts);
    assert.equal(plan.sourceStatuses.processing, 1);
    await fs.writeFile(join(dir, 'orders.jsonl'), '{"id":999}\n');
    await assert.rejects(() => buildStagingPlan(dir), /(SHA-256|byte count) mismatch/);
    await fs.writeFile(join(dir, 'orders.jsonl.partial'), 'incomplete');
    await assert.rejects(() => buildStagingPlan(dir), /incomplete partial/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('staging batches stay in isolated schema and replay is idempotent', async () => {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'daro-wc-stage-replay-'));
  try {
    const manifest = mockManifest();
    const counts = {};
    for (const kind of resources) {
      const content =
        JSON.stringify(kind === 'variations' ? { id: 42, parent_id: 5 } : { id: 42 }) + '\n';
      await fs.writeFile(join(dir, kind + '.jsonl'), content);
      counts[kind] = 1;
      manifest.files[kind] = {
        file: kind + '.jsonl',
        count: 1,
        bytes: Buffer.byteLength(content),
        sha256: digest(content),
      };
    }
    manifest.reconciliation = { counts };
    await fs.writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest));
    const { stageToDatabase } = await import('./woocommerce-stage-import.mjs');
    const plan = await buildStagingPlan(dir);
    const rows = new Map();
    const commands = [];
    let savedSnapshot = null;
    const client = {
      async query(sql, params = []) {
        commands.push(sql);
        if (sql.includes('SELECT expected_counts,captured_at,load_state')) {
          return savedSnapshot
            ? {
                rowCount: 1,
                rows: [
                  {
                    expected_counts: Object.fromEntries(Object.entries(counts).reverse()),
                    captured_at: new Date(plan.capturedAt),
                    load_state: 'complete',
                  },
                ],
              }
            : { rowCount: 0, rows: [] };
        }
        if (sql.includes('INSERT INTO woo_legacy_stage.source_snapshot')) {
          savedSnapshot = params[0];
          return { rowCount: 1 };
        }
        if (sql.includes('INSERT INTO woo_legacy_stage.source_record')) {
          assert.match(sql, /\$7::jsonb/);
          for (let offset = 0; offset < params.length; offset += 7) {
            const row = params.slice(offset, offset + 7);
            rows.set(row[0] + ':' + row[1] + ':' + row[2], JSON.parse(row[6]));
          }
          return { rowCount: params.length / 7 };
        }
        if (sql.includes('SELECT resource_kind,count(*)::int AS n')) {
          return {
            rowCount: resources.length,
            rows: resources.map((kind) => ({ resource_kind: kind, n: counts[kind] })),
          };
        }
        if (sql.includes('SELECT count(*)::int AS n')) {
          return {
            rowCount: 1,
            rows: [
              {
                n: [...rows.keys()].filter((key) =>
                  key.startsWith(params[0] + ':' + params[1] + ':'),
                ).length,
              },
            ],
          };
        }
        return { rowCount: 1 };
      },
    };
    const first = await stageToDatabase({ client, plan });
    assert.equal(first.mode, 'stage_complete_no_commerce_mutation');
    assert.equal(rows.size, 6);
    await stageToDatabase({ client, plan });
    assert.equal(rows.size, 6);
    assert.ok(
      commands.every(
        (sql) =>
          !/\b(?:commerce_order|customer_profile|payment|sku|inventory_balance)\b/i.test(sql),
      ),
    );
    assert.equal([...rows.values()].filter((row) => row.id === 42).length, 6);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
