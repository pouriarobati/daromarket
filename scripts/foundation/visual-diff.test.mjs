import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeVisualDiff } from './visual-diff.mjs';

function pixels(width, height, data) {
  return { width, height, channels: 4, data: Uint8Array.from(data) };
}

test('unchanged screenshot passes the pixel diagnostic', () => {
  const reference = pixels(2, 1, [20, 30, 40, 255, 80, 90, 100, 255]);
  const result = analyzeVisualDiff(reference, pixels(2, 1, [...reference.data]));
  assert.deepEqual(
    { status: result.status, changedPixels: result.changedPixels, bounds: result.bounds },
    { status: 'pixel_match', changedPixels: 0, bounds: null },
  );
});

test('a changed pixel is counted and located without silently passing the baseline', () => {
  const reference = pixels(2, 1, [20, 30, 40, 255, 80, 90, 100, 255]);
  const current = pixels(2, 1, [20, 30, 40, 255, 200, 90, 100, 255]);
  const result = analyzeVisualDiff(reference, current);
  assert.equal(result.status, 'pixel_changed');
  assert.equal(result.changedPixels, 1);
  assert.equal(result.changedPercent, 50);
  assert.deepEqual(result.bounds, { minX: 1, minY: 0, maxX: 1, maxY: 0 });
});

test('minor per-pixel rendering jitter is not reported as a layout change', () => {
  const base = pixels(1, 1, [10, 20, 30, 255]);
  assert.equal(analyzeVisualDiff(base, pixels(1, 1, [12, 23, 36, 255])).status, 'pixel_match');
});

test('different screenshot dimensions require a review, not implicit resize', () => {
  const result = analyzeVisualDiff(
    pixels(1, 1, [1, 2, 3, 255]),
    pixels(2, 1, [1, 2, 3, 255, 1, 2, 3, 255]),
  );
  assert.equal(result.status, 'geometry_changed');
  assert.equal(result.changedPixels, null);
  assert.deepEqual(result.currentSize, { width: 2, height: 1 });
});

test('malformed buffers and invalid thresholds are rejected', () => {
  assert.throws(
    () => analyzeVisualDiff(pixels(1, 1, [0, 0]), pixels(1, 1, [0, 0, 0, 255])),
    /complete RGBA/,
  );
  assert.throws(
    () => analyzeVisualDiff(pixels(1, 1, [0, 0, 0, 255]), pixels(1, 1, [0, 0, 0, 255]), -1),
    /Invalid/,
  );
});
