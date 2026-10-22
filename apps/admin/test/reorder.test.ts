import test from 'node:test';
import assert from 'node:assert/strict';
import { move, moveTo } from '../src/reorder.js';

await test('move shifts one item by one place and leaves the input untouched', () => {
  const values = ['a', 'b', 'c'];
  assert.deepEqual(move(values, 0, 1), ['b', 'a', 'c']);
  assert.deepEqual(move(values, 2, -1), ['a', 'c', 'b']);
  assert.deepEqual(values, ['a', 'b', 'c']);
});

await test('moves past either end return the same array', () => {
  const values = ['a', 'b'];
  assert.equal(move(values, 0, -1), values);
  assert.equal(move(values, 1, 1), values);
  assert.equal(moveTo(values, 0, 5), values);
});

await test('moveTo drops an item at the target index', () => {
  assert.deepEqual(moveTo(['a', 'b', 'c', 'd'], 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moveTo(['a', 'b', 'c', 'd'], 3, 1), ['a', 'd', 'b', 'c']);
});
