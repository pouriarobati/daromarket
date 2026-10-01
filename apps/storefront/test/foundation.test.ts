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
await test('commerce proxy preserves network, cookie multiplicity and cancellation', async () => {
  const controller = new AbortController();
  const response = await proxyCommerce(
    new Request('http://localhost:3000/api/cart', {
      signal: controller.signal,
      headers: { 'x-forwarded-for': '192.0.2.15' },
    }),
    '/api/v1/storefront/cart',
    (_url, options) => {
      assert.equal(new Headers(options?.headers).get('x-forwarded-for'), '192.0.2.15');
      assert.ok(options?.signal);
      controller.abort();
      assert.equal(options.signal.aborted, true);
      const headers = new Headers();
      headers.append('set-cookie', 'first=1; Path=/; HttpOnly');
      headers.append('set-cookie', 'second=2; Path=/; HttpOnly');
      return Promise.resolve(new Response('{}', { headers }));
    },
  );
  assert.equal(response.headers.getSetCookie().length, 2);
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
