import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { verifyWooCommerceSnapshot } from './woocommerce-verify-snapshot.mjs';

async function fixture() {
  const dir = await fs.mkdtemp(join(os.tmpdir(), 'daro-wc-verify-'));
  const body = '{"id":1,"name":"A"}\n{"id":2,"name":"B"}\n';
  await fs.writeFile(join(dir, 'products.jsonl'), body, 'utf8');
  const hash = createHash('sha256').update(body).digest('hex');
  await fs.writeFile(
    join(dir, 'manifest.json'),
    JSON.stringify({
      schemaVersion: 2,
      sourceKind: 'legacy_woocommerce',
      sourceOrigin: 'https://daromarket.com',
      capturedAt: '2026-10-09T00:00:00.000Z',
      completedAt: '2026-10-09T00:01:00.000Z',
      mode: 'read_only_snapshot',
      include: ['products'],
      files: {
        products: {
          file: 'products.jsonl',
          count: 2,
          bytes: Buffer.byteLength(body),
          sha256: hash,
        },
      },
      reconciliation: {
        counts: { products: 2 },
        distributions: { orderStatuses: {} },
        references: { missingOrderProductIds: [] },
      },
    }),
    'utf8',
  );
  return dir;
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
