import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { verifyWooCommerceSnapshot } from './woocommerce-verify-snapshot.mjs';

async function writeFixture(resources) {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'daro-wc-verify-'));
  const files = {};
  const counts = {};
  for (const [kind, rows] of Object.entries(resources)) {
    const body = rows.map((row) => JSON.stringify(row)).join('\n') + '\n';
    const file = kind + '.jsonl';
    await fs.writeFile(join(dir, file), body, 'utf8');
    files[kind] = {
      file,
      count: rows.length,
      bytes: Buffer.byteLength(body),
      sha256: createHash('sha256').update(body).digest('hex'),
    };
    counts[kind] = rows.length;
  }
  await fs.writeFile(
    join(dir, 'manifest.json'),
    JSON.stringify({
      schemaVersion: 2,
      sourceKind: 'legacy_woocommerce',
      sourceOrigin: 'https://daromarket.com',
      capturedAt: '2026-10-09T00:00:00.000Z',
      completedAt: '2026-10-09T00:01:00.000Z',
      mode: 'read_only_snapshot',
      include: Object.keys(resources),
      files,
      reconciliation: {
        counts,
        distributions: { orderStatuses: {} },
        references: { missingOrderProductIds: [] },
      },
    }),
    'utf8',
  );
  return dir;
}

async function fixture() {
  return writeFixture({
    products: [
      { id: 1, name: 'A' },
      { id: 2, name: 'B' },
    ],
  });
}

test('verifier recomputes snapshot hashes, counts and monotonic IDs', async () => {
  const dir = await fixture();
  try {
    const report = await verifyWooCommerceSnapshot(dir);
    assert.equal(report.ok, true);
    assert.equal(report.files.products.count, 2);
    assert.equal(report.files.products.lastId, 2);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('verifier accepts deterministic Variation parent grouping even when ids are not globally monotonic', async () => {
  const dir = await writeFixture({
    variations: [
      { id: 11002, parent_id: 5392 },
      { id: 11003, parent_id: 5392 },
      { id: 10987, parent_id: 5553 },
      { id: 10988, parent_id: 5553 },
    ],
  });
  try {
    const report = await verifyWooCommerceSnapshot(dir);
    assert.equal(report.ok, true);
    assert.equal(report.files.variations.count, 4);
    assert.equal(report.files.variations.lastId, 10988);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('verifier refuses duplicate Variation ids even across different parents', async () => {
  const dir = await writeFixture({
    variations: [
      { id: 11002, parent_id: 5392 },
      { id: 11002, parent_id: 5553 },
    ],
  });
  try {
    await assert.rejects(verifyWooCommerceSnapshot(dir), /Duplicate Variation id/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('verifier refuses snapshots with partial files', async () => {
  const dir = await fixture();
  try {
    await fs.writeFile(join(dir, 'customers.jsonl.partial'), '{"id":3}\n', 'utf8');
    await assert.rejects(verifyWooCommerceSnapshot(dir), /incomplete partial files/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('verifier refuses mutated evidence', async () => {
  const dir = await fixture();
  try {
    await fs.appendFile(join(dir, 'products.jsonl'), '{"id":3}\n', 'utf8');
    await assert.rejects(verifyWooCommerceSnapshot(dir), /byte count mismatch|SHA-256 mismatch/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
