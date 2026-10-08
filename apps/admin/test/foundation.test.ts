import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FoundationPage } from '../src/FoundationPage.js';
import { readFileSync } from 'node:fs';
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

await test('Admin typography targets IRANSansXV with self-hosted Vazirmatn fallback', () => {
  const entry = readFileSync('src/main.tsx', 'utf8');
  const foundation = readFileSync('src/styles/00-foundation.css', 'utf8');
  assert.match(entry, /@fontsource-variable\/vazirmatn/);
  assert.match(
    foundation,
    /--admin-font-body: 'IRANSansXV', 'Vazirmatn Variable', Tahoma, Arial, system-ui, sans-serif/,
  );
  assert.match(foundation, /font-family: var\(--admin-font-body\)/);
});
