import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FoundationPage } from '../src/FoundationPage.js';
import { loadStorefrontConfig } from '../src/config/server.js';
await test('technical server render expresses availability accessibly', () => {
  assert.match(
    renderToStaticMarkup(createElement(FoundationPage, { available: true })),
    /<main>.*Service available/,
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
