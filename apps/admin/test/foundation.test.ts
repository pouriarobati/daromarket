import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FoundationPage } from '../src/FoundationPage.js';
import { readPublicConfig } from '../src/config/public.js';
await test('Admin technical states and public configuration remain separate', () => {
  for (const [available, label] of [
    [null, 'Checking service'],
    [true, 'Service available'],
    [false, 'Service unavailable'],
  ] as const)
    assert.match(
      renderToStaticMarkup(createElement(FoundationPage, { available })),
      new RegExp(label),
    );
  assert.throws(() =>
    readPublicConfig({ apiOrigin: 'https://user:secret@example.com' }, 'http://localhost'),
  );
  assert.equal(readPublicConfig({}, 'http://localhost:5173').apiOrigin, 'http://localhost:5173');
});
