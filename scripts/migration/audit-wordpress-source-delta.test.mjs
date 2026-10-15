import assert from 'node:assert/strict';
import test from 'node:test';
import { compareBlogSources } from './audit-wordpress-source-delta.mjs';

const original = [
  { id: 10, modified_gmt: '2026-10-11T00:00:00', slug: 'آموزش' },
  { id: 11, modified_gmt: '2026-10-11T00:00:00', slug: 'old' },
  { id: 12, modified_gmt: '2026-10-11T00:00:00', slug: 'retired' },
];

test('WordPress blog delta detects exact new/changed/deleted IDs without carrying article content', () => {
  const result = compareBlogSources(original, [
    { id: 10, modified_gmt: '2026-10-11T00:00:00', slug: '%D8%A2%D9%85%D9%88%D8%B2%D8%B4' },
    { id: 11, modified_gmt: '2026-10-12T00:00:00', slug: 'old' },
    { id: 13, modified_gmt: '2026-10-12T00:00:00', slug: 'new' },
  ]);
  assert.deepEqual(result.added, [13]);
  assert.deepEqual(result.removed, [12]);
  assert.deepEqual(result.modified, [11]);
  assert.equal(result.passed, false);
  assert.equal(result.snapshotCount, 3);
  assert.equal(result.liveCount, 3);
  assert.ok(!JSON.stringify(result).includes('email'));
});

test('Blog delta passes semantically identical sources and rejects duplicate or malformed IDs', () => {
  const same = compareBlogSources(
    original,
    original.map((row) => ({ ...row })),
  );
  assert.equal(same.passed, true);
  assert.deepEqual(same.modified, []);
  assert.throws(() => compareBlogSources(original, [...original, original[0]]), /duplicate/);
  assert.throws(() => compareBlogSources(original, [{ id: '10' }]), /invalid/);
});
