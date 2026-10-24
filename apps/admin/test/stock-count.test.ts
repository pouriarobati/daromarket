import test from 'node:test';
import assert from 'node:assert/strict';
import { stockCountDelta } from '../src/catalog/stock-count.js';
await test('absolute physical count supports zero and both directions without losing precision', () => {
  assert.equal(stockCountDelta('12', '5'), '7');
  assert.equal(stockCountDelta('2', '5'), '-3');
  assert.equal(stockCountDelta('0', '5'), '-5');
  assert.throws(() => stockCountDelta('-1', '5'));
  assert.throws(() => stockCountDelta('1.5', '5'));
  assert.throws(() => stockCountDelta('5', '5'));
});
