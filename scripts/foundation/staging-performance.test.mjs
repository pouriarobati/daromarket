import assert from 'node:assert/strict';
import test from 'node:test';
import { stagingLoadPlan, stagingPreflight } from './staging-performance.mjs';

const stage = {
  DARO_STAGING_CONFIRM: 'staging',
  DARO_STAGING_LOAD_CONFIRM: 'READ_ONLY_STAGING',
  DARO_STAGING_PUBLIC_ORIGIN: 'https://store.staging.example.org',
  DARO_STAGING_API_ORIGIN: 'https://api.staging.example.org',
  DARO_STAGING_ADMIN_ORIGIN: 'https://admin.staging.example.org',
  DARO_STAGING_LOAD_ALLOWED_HOSTS:
    'store.staging.example.org,api.staging.example.org,admin.staging.example.org',
};

test('staging load requires two confirmations and an explicit host allowlist', () => {
  assert.throws(
    () => stagingLoadPlan({ ...stage, DARO_STAGING_LOAD_CONFIRM: '' }),
    /READ_ONLY_STAGING/,
  );
  assert.throws(() => stagingLoadPlan({ ...stage, DARO_STAGING_CONFIRM: '' }), /staging/);
  assert.throws(
    () => stagingLoadPlan({ ...stage, DARO_STAGING_LOAD_ALLOWED_HOSTS: '' }),
    /allowlist/,
  );
  const plan = stagingLoadPlan(stage);
  assert.equal(plan.scenarios.length, 3);
  assert.equal(plan.requests, 30);
  assert.equal(plan.concurrency, 3);
  assert.throws(() => stagingLoadPlan({ ...stage, DARO_STAGING_LOAD_CONCURRENCY: '99' }), /bounds/);
});

test('public production domains never pass a staging load allowlist', () => {
  assert.throws(
    () =>
      stagingLoadPlan({
        ...stage,
        DARO_STAGING_PUBLIC_ORIGIN: 'https://daromarket.com',
        DARO_STAGING_LOAD_ALLOWED_HOSTS: stage.DARO_STAGING_LOAD_ALLOWED_HOSTS + ',daromarket.com',
      }),
    /Production/,
  );
});

test('read-only preflight checks ready JSON and noindex on store and admin', async () => {
  const plan = stagingLoadPlan(stage);
  const calls = [];
  const allowed = async (url, options) => {
    calls.push([url, options.method]);
    if (url.includes('health/ready'))
      return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
    return new Response('safe', { status: 200, headers: { 'x-robots-tag': 'noindex, nofollow' } });
  };
  await stagingPreflight(plan, allowed);
  assert.equal(calls.length, 3);
  assert.ok(calls.every(([, method]) => method === 'GET'));
  await assert.rejects(
    stagingPreflight(plan, async (url) =>
      url.includes('health/ready')
        ? new Response(JSON.stringify({ status: 'ok' }), { status: 200 })
        : new Response('oops', { status: 200 }),
    ),
    /noindex/,
  );
});
