import test from 'node:test';
import assert from 'node:assert/strict';
import { parseScores } from '../src/catalog/ranking-input.js';

const first = '00000000-0000-4000-8000-000000000001';
const second = '00000000-0000-4000-8000-000000000002';

await test('category ranking CSV parser keeps exact product ids and decimal score strings', () => {
  assert.deepEqual(
    parseScores(`productId,score
${first},12.5000
${second};-0.25`),
    [
      { productId: first, score: '12.5000' },
      { productId: second, score: '-0.25' },
    ],
  );
});

await test('category ranking CSV parser rejects duplicates and malformed scores', () => {
  assert.throws(
    () =>
      parseScores(`${first},1
${first},2`),
    /تکراری/,
  );
  assert.throws(() => parseScores(`${first},1e6`), /Score/);
  assert.throws(() => parseScores('not-a-uuid,1'), /Product ID/);
});
