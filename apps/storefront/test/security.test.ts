import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildStorefrontCsp } from '../src/security/csp.js';

await test('public non-indexable preview lets Google crawl to observe noindex', () => {
  const robots = readFileSync('app/robots.txt/route.ts', 'utf8');
  const proxy = readFileSync('proxy.ts', 'utf8');
  assert.match(robots, /indexable \? robotsText\(publicOrigin\) : 'User-agent: \*\\nAllow: \/\\n'/);
  assert.match(
    proxy,
    /if \(!config\.indexable\) response\.headers\.set\('X-Robots-Tag', 'noindex, nofollow'\)/,
  );
});

await test('storefront CSP is nonce-bound and production hardened', () => {
  const csp = buildStorefrontCsp('YWJjZA==', 'production', 'https://media.example.test');
  assert.match(csp, /script-src 'self' 'nonce-YWJjZA==' 'strict-dynamic'/);
  assert.match(
    csp,
    /img-src 'self' blob: data: https:\/\/media\.example\.test https:\/\/trustseal\.enamad\.ir/,
  );
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /upgrade-insecure-requests/);
  assert.doesNotMatch(csp, /unsafe-eval/);
});

await test('storefront CSP permits dev tooling without weakening production scripts', () => {
  const csp = buildStorefrontCsp('YWJjZA==', 'development', 'http://localhost:3100');
  assert.match(csp, /'unsafe-eval'/);
  assert.match(csp, /style-src-attr 'unsafe-inline'/);
  assert.doesNotMatch(csp, /upgrade-insecure-requests/);
  assert.throws(() => buildStorefrontCsp('bad nonce', 'production', 'https://media.example.test'));
});

await test('staging renders the server path independently of indexing', async () => {
  const { loadStorefrontConfig, loadStorefrontFeatures } = await import('../src/config/server.js');
  assert.deepEqual(loadStorefrontFeatures({}), { cartQuantityControls: true });
  const env = {
    DARO_ENV: 'production',
    DARO_API_ORIGIN: 'https://api.example.test',
    DARO_PUBLIC_ORIGIN: 'https://shop.example.test',
    DARO_MEDIA_ORIGIN: 'https://media.example.test',
    DARO_STOREFRONT_INDEXABLE: 'false',
  };
  assert.equal(loadStorefrontConfig(env).renderMode, 'server');
  assert.equal(loadStorefrontConfig(env).indexable, false);
  assert.equal(loadStorefrontConfig(env).features.cartQuantityControls, true);
  assert.equal(
    loadStorefrontConfig({ ...env, DARO_STOREFRONT_CART_QUANTITY_CONTROLS: 'false' }).features
      .cartQuantityControls,
    false,
  );
  assert.throws(() =>
    loadStorefrontConfig({ ...env, DARO_STOREFRONT_CART_QUANTITY_CONTROLS: 'yes' }),
  );
  assert.equal(loadStorefrontConfig({ DARO_ENV: 'development' }).renderMode, 'server');
  assert.throws(() => loadStorefrontConfig({ ...env, DARO_STOREFRONT_RENDER_MODE: 'client' }));
});
