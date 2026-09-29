import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FoundationPage } from '../src/FoundationPage.js';
import { StorefrontShell } from '../src/shell/StorefrontShell.js';
import { loadStorefrontConfig } from '../src/config/server.js';
import { proxyCommerce } from '../src/commerce/proxy.js';
await test('technical server render expresses availability accessibly', () => {
  assert.match(
    renderToStaticMarkup(
      createElement(StorefrontShell, {
        currentPath: '/foundation',
        children: createElement(FoundationPage, { available: true }),
      }),
    ),
    /<main\b[^>]*>.*Service available/,
  );
  assert.match(
    renderToStaticMarkup(createElement(FoundationPage, { available: false })),
    /Service unavailable/,
  );
  assert.throws(() => loadStorefrontConfig({ DARO_ENV: 'production' }));
  assert.throws(() =>
    loadStorefrontConfig({
      DARO_ENV: 'production',
      DARO_API_ORIGIN: 'https://user:secret@example.com',
    }),
  );
});

await test('commerce proxy returns a stable 503 problem when the upstream API is unavailable', async () => {
  const unavailableTransport: typeof fetch = () =>
    Promise.reject(new Error('synthetic upstream outage'));
  const response = await proxyCommerce(
    new Request('http://localhost:3000/api/cart', { method: 'GET' }),
    '/api/v1/storefront/cart',
    unavailableTransport,
  );
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('content-type'), 'application/problem+json; charset=utf-8');
  assert.deepEqual(await response.json(), {
    type: 'urn:daromarket:problem:ServiceUnavailable',
    title: 'Service unavailable',
    status: 503,
    code: 'ServiceUnavailable',
    detail: 'The upstream commerce service is unavailable.',
  });
});
