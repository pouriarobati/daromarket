import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('admin data tables remain horizontally scrollable on narrow viewports', () => {
  const base = readFileSync('src/styles/20-components.css', 'utf8');
  const theme = readFileSync('src/styles/50-modern-theme.css', 'utf8');

  for (const css of [base, theme]) {
    const rule = css.match(/\.data-table-wrap\s*\{([\s\S]*?)\}/)?.[1] ?? '';
    assert.match(rule, /min-width:\s*0/);
    assert.match(rule, /max-width:\s*100%/);
    assert.match(rule, /overflow-x:\s*auto/);
    assert.doesNotMatch(rule, /overflow-x:\s*hidden/);
  }

  assert.match(base, /\.data-table\s*\{[\s\S]*?min-width:\s*800px/);
});
