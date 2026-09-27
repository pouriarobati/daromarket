import assert from 'node:assert/strict';
import { test } from 'node:test';
import { productionTargets, runProductionSmoke } from './production-smoke.mjs';

const env = {
  DARO_PRODUCTION_CONFIRM: 'production',
  DARO_PRODUCTION_PUBLIC_ORIGIN: 'https://www.example.test',
  DARO_PRODUCTION_API_ORIGIN: 'https://api.example.test',
  DARO_PRODUCTION_ADMIN_ORIGIN: 'https://admin.example.test',
};
const headers = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=31536000',
  'content-security-policy': "default-src 'self'; frame-ancestors 'none'",
};
const ok = (body = '', extra = {}) =>
  new Response(body, { status: 200, headers: { ...headers, ...extra } });

test('production origins require confirmation and distinct HTTPS origins', () => {
  assert.deepEqual(productionTargets(env), {
    publicOrigin: env.DARO_PRODUCTION_PUBLIC_ORIGIN,
    apiOrigin: env.DARO_PRODUCTION_API_ORIGIN,
    adminOrigin: env.DARO_PRODUCTION_ADMIN_ORIGIN,
  });
  assert.throws(() => productionTargets({ ...env, DARO_PRODUCTION_CONFIRM: undefined }));
  assert.throws(() =>
    productionTargets({ ...env, DARO_PRODUCTION_PUBLIC_ORIGIN: 'http://example.test' }),
  );
});

test('production smoke validates indexability and health without mutations', async () => {
  const seen = [];
  const fakeFetch = async (url, init) => {
    seen.push([url, init.method]);
    if (url.includes('/api/v1/health/'))
      return ok(JSON.stringify({ status: 'ok' }), { 'content-type': 'application/json' });
    if (url === env.DARO_PRODUCTION_PUBLIC_ORIGIN + '/') return ok('<html/>');
    if (url.endsWith('/robots.txt')) return ok('User-agent: *', { 'content-type': 'text/plain' });
    if (url.endsWith('/sitemap.xml'))
      return ok('<sitemapindex/>', { 'content-type': 'application/xml' });
    if (url === env.DARO_PRODUCTION_ADMIN_ORIGIN + '/')
      return ok('<html/>', { 'x-robots-tag': 'noindex, nofollow' });
    throw new Error('Unexpected URL ' + url);
  };
  await runProductionSmoke(env, fakeFetch);
  assert.ok(seen.every((entry) => entry[1] === 'GET'));
});

test('production smoke fails closed if Storefront is noindex', async () => {
  const fakeFetch = async (url) => {
    if (url.includes('/api/v1/health/')) return ok(JSON.stringify({ status: 'ok' }));
    if (url === env.DARO_PRODUCTION_PUBLIC_ORIGIN + '/')
      return ok('<html/>', { 'x-robots-tag': 'noindex' });
    throw new Error('should stop');
  };
  await assert.rejects(() => runProductionSmoke(env, fakeFetch), /must not be noindex/);
});
