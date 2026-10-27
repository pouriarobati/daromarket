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

await test('article listing uses the admin table system and bounds long content', () => {
  const page = readFileSync('src/content/ArticlesAdmin.tsx', 'utf8');
  const css = readFileSync('src/content/articles-admin.css', 'utf8');

  assert.match(page, /className="data-table-wrap articles-list__table-wrap"/);
  assert.match(page, /className="data-table articles-list__table"/);
  assert.match(page, /className="inline-controls articles-list__filter-form"/);
  assert.match(page, /className="articles-list__title"/);
  assert.match(page, /className="articles-list__slug"/);
  assert.match(css, /\.articles-list__table\s*\{[^}]*min-width:\s*1160px/);
  assert.match(css, /-webkit-line-clamp:\s*2/);
  assert.match(css, /text-overflow:\s*ellipsis/);
  assert.match(css, /\.articles-list__edit-link\s*\{[^}]*white-space:\s*nowrap/);
});
