import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

await test('admin sidebar uses exactly the approved logo art, not the legacy D letter', () => {
  const shell = readFileSync('src/AdminShell.tsx', 'utf8');
  const css = readFileSync('src/styles/50-modern-theme.css', 'utf8');
  const file = readFileSync('public/brand/approved-horizontal.webp');
  assert.match(shell, /src="\/brand\/approved-horizontal\.webp"/);
  assert.match(shell, /alt="دارومارکت"/);
  assert.doesNotMatch(shell, /admin-brand__mark/);
  assert.match(css, /\.admin-brand__approved-logo/);
  assert.equal(file.toString('ascii', 0, 4), 'RIFF');
  assert.equal(file.toString('ascii', 8, 12), 'WEBP');
});
