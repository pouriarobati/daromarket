import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadVerifiedApprovedReviews } from './legacy-review-sales.mjs';

async function fixture(rows) {
  const folder = await mkdtemp(join(tmpdir(), 'daro-woo-reviews-'));
  const contents = rows.map((row) => JSON.stringify(row)).join('\n') + '\n';
  const bytes = Buffer.from(contents, 'utf8');
  const manifest = {
    sourceKind: 'legacy_woocommerce',
    sourceOrigin: 'https://daromarket.com',
    mode: 'read_only_snapshot',
    files: {
      reviews: {
        file: 'reviews.jsonl',
        count: rows.length,
        bytes: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      },
    },
  };
  await writeFile(join(folder, 'reviews.jsonl'), bytes);
  const manifestFile = join(folder, 'manifest.json');
  await writeFile(manifestFile, JSON.stringify(manifest));
  return { folder, manifestFile };
}

const approved = {
  id: 1234,
  product_id: 875,
  reviewer: 'Sample',
  reviewer_email: 'private@example.invalid',
  reviewer_ip: '192.0.2.1',
  rating: 5,
  review: '<p>OK</p>',
  status: 'approved',
  date_created_gmt: '2024-01-01T00:00:00',
  verified: true,
};

await test('verified authenticated reviews omit private fields and exclude non-approved records', async () => {
  const input = await fixture([approved, { ...approved, id: 1235, status: 'hold' }]);
  try {
    const result = await loadVerifiedApprovedReviews(input.manifestFile);
    assert.equal(result.length, 1);
    assert.deepEqual(Object.keys(result[0]).sort(), [
      'date_created_gmt',
      'id',
      'parent',
      'product_id',
      'rating',
      'review',
      'reviewer',
      'verified',
    ]);
    assert.equal(JSON.stringify(result).includes('private@example.invalid'), false);
    assert.equal(JSON.stringify(result).includes('192.0.2.1'), false);
  } finally {
    await rm(input.folder, { recursive: true, force: true });
  }
});

await test('verified authenticated reviews reject altered source and duplicate ids', async () => {
  const input = await fixture([approved]);
  try {
    await writeFile(
      join(input.folder, 'reviews.jsonl'),
      JSON.stringify({ ...approved, rating: 1 }) + '\n',
    );
    await assert.rejects(loadVerifiedApprovedReviews(input.manifestFile), /integrity check failed/);
  } finally {
    await rm(input.folder, { recursive: true, force: true });
  }
  const duplicate = await fixture([approved, approved]);
  try {
    await assert.rejects(
      loadVerifiedApprovedReviews(duplicate.manifestFile),
      /duplicate review identity/,
    );
  } finally {
    await rm(duplicate.folder, { recursive: true, force: true });
  }
});
