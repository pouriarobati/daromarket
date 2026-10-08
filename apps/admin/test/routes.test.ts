import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('Admin router registers operational and access workspace routes', () => {
  const entry = readFileSync('src/main.tsx', 'utf8');
  for (const route of ['/operations/data-quality', '/operations/jobs', '/access']) {
    assert.match(entry, new RegExp("'" + route.replaceAll('/', '\\/') + "'"));
  }
});
