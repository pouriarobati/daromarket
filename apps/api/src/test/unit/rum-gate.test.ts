import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRumReleaseGate } from '../../modules/analytics/rum-gate.js';

const policy = {
  minSamples: 100,
  budgets: { lcp: 2500, inp: 200, cls: 0.1 },
  maxRegressionPct: { lcp: 10, inp: 10, cls: 10 },
};

void test('RUM release gate requires sample sufficiency before PASS', () => {
  const [result] = evaluateRumReleaseGate(
    [
      {
        routeClass: 'home',
        deviceClass: 'mobile',
        metric: 'lcp',
        currentSamples: 99,
        currentP75: 2000,
        baselineSamples: 100,
        baselineP75: 1950,
      },
    ],
    policy,
  );
  assert.equal(result?.status, 'insufficient_data');
  assert.deepEqual(result?.reasons, ['current_sample_count_below_minimum']);
});

void test('RUM release gate fails on absolute budget or release regression', () => {
  const results = evaluateRumReleaseGate(
    [
      {
        routeClass: 'product',
        deviceClass: 'desktop',
        metric: 'lcp',
        currentSamples: 120,
        currentP75: 2600,
        baselineSamples: 130,
        baselineP75: 2200,
      },
      {
        routeClass: 'cart',
        deviceClass: 'mobile',
        metric: 'inp',
        currentSamples: 110,
        currentP75: 190,
        baselineSamples: 120,
        baselineP75: 160,
      },
    ],
    policy,
  );
  assert.equal(results[0]?.status, 'fail');
  assert.deepEqual(results[0]?.reasons, ['budget_exceeded', 'release_regression_exceeded']);
  assert.equal(results[1]?.status, 'fail');
  assert.deepEqual(results[1]?.reasons, ['release_regression_exceeded']);
});

void test('RUM release gate passes only when samples, budget and regression all pass', () => {
  const [result] = evaluateRumReleaseGate(
    [
      {
        routeClass: 'checkout',
        deviceClass: 'desktop',
        metric: 'cls',
        currentSamples: 200,
        currentP75: 0.08,
        baselineSamples: 180,
        baselineP75: 0.075,
      },
    ],
    policy,
  );
  assert.equal(result?.status, 'pass');
  assert.equal(result?.regressionPct, 6.67);
  assert.deepEqual(result?.reasons, []);
});
