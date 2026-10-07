import test from 'node:test';
import assert from 'node:assert/strict';
import {
  retentionCutoffs,
  retentionPolicyFromEnvironment,
} from '../../foundation/retention.js';

void test('retention policy is disabled unless explicitly and completely configured', () => {
  assert.equal(retentionPolicyFromEnvironment({}), null);
  assert.throws(
    () => retentionPolicyFromEnvironment({ DARO_RETENTION_ANALYTICS_DAYS: '30' }),
    /Incomplete retention policy/,
  );
});

void test('retention policy parses bounded owner-supplied durations and cadence', () => {
  const policy = retentionPolicyFromEnvironment({
    DARO_RETENTION_ANALYTICS_DAYS: '90',
    DARO_RETENTION_AUTH_CHALLENGE_DAYS: '7',
    DARO_RETENTION_SESSION_DAYS: '30',
    DARO_RETENTION_RATE_LIMIT_DAYS: '2',
    DARO_RETENTION_BATCH_SIZE: '250',
    DARO_RETENTION_SWEEP_INTERVAL_MINUTES: '60',
  });
  assert.deepEqual(policy, {
    analyticsDays: 90,
    authChallengeDays: 7,
    sessionDays: 30,
    rateLimitDays: 2,
    batchSize: 250,
    sweepIntervalMinutes: 60,
  });
});

void test('retention cutoffs keep data classes separate', () => {
  const now = new Date('2026-10-07T12:00:00.000Z');
  const policy = {
    analyticsDays: 90,
    authChallengeDays: 7,
    sessionDays: 30,
    rateLimitDays: 2,
    batchSize: 100,
    sweepIntervalMinutes: 60,
  };
  const cutoffs = retentionCutoffs(policy, now);
  assert.equal(cutoffs.analytics.toISOString(), '2026-07-09T12:00:00.000Z');
  assert.equal(cutoffs.rum.toISOString(), cutoffs.analytics.toISOString());
  assert.equal(cutoffs.customer_otp.toISOString(), '2026-09-30T12:00:00.000Z');
  assert.equal(cutoffs.staff_challenge.toISOString(), cutoffs.customer_otp.toISOString());
  assert.equal(cutoffs.customer_session.toISOString(), '2026-09-07T12:00:00.000Z');
  assert.equal(cutoffs.staff_session.toISOString(), cutoffs.customer_session.toISOString());
  assert.equal(cutoffs.rate_limit.toISOString(), '2026-10-05T12:00:00.000Z');
});

void test('retention policy rejects zero, excessive batch and too-frequent sweep', () => {
  const base = {
    DARO_RETENTION_ANALYTICS_DAYS: '90',
    DARO_RETENTION_AUTH_CHALLENGE_DAYS: '7',
    DARO_RETENTION_SESSION_DAYS: '30',
    DARO_RETENTION_RATE_LIMIT_DAYS: '2',
    DARO_RETENTION_BATCH_SIZE: '250',
    DARO_RETENTION_SWEEP_INTERVAL_MINUTES: '60',
  };
  assert.throws(
    () => retentionPolicyFromEnvironment({ ...base, DARO_RETENTION_ANALYTICS_DAYS: '0' }),
    /Invalid retention policy/,
  );
  assert.throws(
    () => retentionPolicyFromEnvironment({ ...base, DARO_RETENTION_BATCH_SIZE: '1001' }),
    /Invalid retention policy/,
  );
  assert.throws(
    () =>
      retentionPolicyFromEnvironment({
        ...base,
        DARO_RETENTION_SWEEP_INTERVAL_MINUTES: '1',
      }),
    /Invalid retention policy/,
  );
});
