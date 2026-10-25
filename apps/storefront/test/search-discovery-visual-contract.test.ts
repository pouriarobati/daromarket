import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('discovery page has one form search icon, a trailing clear action and a scoped full-bleed surface', () => {
  const source = readFileSync('src/search/SearchDiscovery.tsx', 'utf8');
  const styles = readFileSync('src/search/search-discovery.css', 'utf8');
  const form = source.split('<form className="search-discovery__form"')[1]!.split('</form>')[0]!;
  assert.doesNotMatch(form, /^\s*<Search aria-hidden="true" \/>/);
  assert.match(form, /className="search-discovery__submit"/);
  assert.match(form, /className="search-discovery__clear"/);
  assert.match(
    styles,
    /#main-content\.search-discovery\s*\{[\s\S]*?display: block;[\s\S]*?padding: 0;[\s\S]*?box-shadow: none;/,
  );
  assert.match(styles, /\.search-discovery__submit\s*\{\s*order: -1;/);
  assert.match(styles, /\.search-discovery__form input:focus-visible[\s\S]*?outline: 0;/);
});

await test('suggestions and category cards follow compact reference hierarchy', () => {
  const source = readFileSync('src/search/SearchDiscovery.tsx', 'utf8');
  const styles = readFileSync('src/search/search-discovery.css', 'utf8');
  assert.ok(source.indexOf('className="search-discovery__all"') < source.indexOf('{keywords'));
  assert.match(source, /<ArrowUpRight aria-hidden="true" className="search-discovery__open-icon"/);
  assert.match(source, /categoryFallback\(category\.name\)/);
  assert.match(source, /primary=\{index < 3\}/);
  assert.match(styles, /\.search-discovery__category > span:last-child\s*\{\s*order: -1;/);
  assert.match(styles, /\.search-discovery__results a\s*\{[\s\S]*?min-block-size: 50px;/);
});
