import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runStagingSmoke, stagingTargets } from './staging-smoke.mjs';

const env = {
  DARO_STAGING_CONFIRM: 'staging',
  DARO_STAGING_PUBLIC_ORIGIN: 'https://stage.example.test',
  DARO_STAGING_API_ORIGIN: 'https://api-stage.example.test',
  DARO_STAGING_ADMIN_ORIGIN: 'https://admin-stage.example.test',
};
const securityHeaders = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), usb=()',
  'strict-transport-security': 'max-age=31536000',
  'content-security-policy': "default-src 'self'; frame-ancestors 'none'",
};

function ok(body = '', headers = {}) {
  return new Response(body, { status: 200, headers });
}

test('staging target contract requires explicit staging and distinct HTTPS origins', () => {
  assert.deepEqual(stagingTargets(env), {
    publicOrigin: env.DARO_STAGING_PUBLIC_ORIGIN,
    apiOrigin: env.DARO_STAGING_API_ORIGIN,
    adminOrigin: env.DARO_STAGING_ADMIN_ORIGIN,
  });
  assert.throws(() => stagingTargets({ ...env, DARO_STAGING_CONFIRM: undefined }));
  assert.throws(() =>
    stagingTargets({ ...env, DARO_STAGING_ADMIN_ORIGIN: env.DARO_STAGING_PUBLIC_ORIGIN }),
  );
  assert.throws(() => stagingTargets({ ...env, DARO_STAGING_PUBLIC_ORIGIN: 'http://stage.test' }));
});
test('staging smoke verifies health, noindex and SEO endpoints without mutations', async () => {
  const seen = [];
  const fakeFetch = async (url, init) => {
    seen.push([url, init.method, init.redirect]);
    if (url.endsWith('/api/v1/health/live') || url.endsWith('/api/v1/health/ready'))
      return ok(JSON.stringify({ status: 'ok' }), {
        ...securityHeaders,
        'content-type': 'application/json',
      });
    if (url === env.DARO_STAGING_PUBLIC_ORIGIN + '/')
      return ok('<html></html>', {
        ...securityHeaders,
        'x-robots-tag': 'noindex, nofollow',
      });
    if (url.endsWith('/robots.txt')) return ok('User-agent: *\n', { 'content-type': 'text/plain' });
    if (url.endsWith('/sitemap.xml'))
      return ok('<sitemapindex/>', { 'content-type': 'application/xml' });
    if (url.endsWith('/sitemap_index.xml'))
      return new Response(null, {
        status: 308,
        headers: { location: env.DARO_STAGING_PUBLIC_ORIGIN + '/sitemap.xml' },
      });
    if (url === env.DARO_STAGING_ADMIN_ORIGIN + '/')
      return ok('<html></html>', { ...securityHeaders, 'x-robots-tag': 'noindex' });
    throw new Error('Unexpected URL ' + url);
  };
  await runStagingSmoke(env, fakeFetch);
  assert.ok(seen.every((entry) => entry[1] === 'GET'));
  assert.equal(seen.find((entry) => entry[0].endsWith('/sitemap_index.xml'))?.[2], 'manual');
});
test('staging smoke fails closed when ingress does not mark public surfaces noindex', async () => {
  const fakeFetch = async (url) => {
    if (url.endsWith('/api/v1/health/live') || url.endsWith('/api/v1/health/ready'))
      return ok(JSON.stringify({ status: 'ok' }), securityHeaders);
    if (url === env.DARO_STAGING_PUBLIC_ORIGIN + '/')
      return ok('<html></html>', securityHeaders);
    throw new Error('Should stop before later checks');
  };
  await assert.rejects(
    () => runStagingSmoke(env, fakeFetch),
    /Storefront missing X-Robots-Tag noindex/,
  );
});
