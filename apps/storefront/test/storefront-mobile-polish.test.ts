import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('mobile search uses compact copy and icon-only submit layout', () => {
  const component = readFileSync('src/shell/HeaderSearch.tsx', 'utf8');
  const css = readFileSync('src/shell/shell.css', 'utf8');
  assert.match(component, /placeholder="جستجو در دارومارکت…"/);
  assert.match(
    css,
    /@media \(max-width: 39\.99rem\)[\s\S]*?\.shell-search[\s\S]*?grid-template-columns: minmax\(0, 1fr\) 3\.25rem/,
  );
  assert.match(css, /\.shell-search button svg[\s\S]*?display: block/);
});

await test('mobile PLP progressively loads the next page while retaining crawlable next links', () => {
  const source = readFileSync('src/product-discovery/ProgressiveProductGrid.tsx', 'utf8');
  assert.match(source, /IntersectionObserver/);
  assert.match(source, /max-width: 39\.99rem/);
  assert.match(source, /rootMargin: '600px 0px'/);
  assert.match(source, /rel="next"/);
  assert.match(source, /progressive-pagination__sentinel/);
});

await test('Quick PDP consumes the backdrop click before closing the modal', () => {
  const source = readFileSync('src/product-discovery/ProductQuickView.tsx', 'utf8');
  assert.match(source, /onClick=\{\(event\) => \{/);
  assert.match(source, /event\.target !== event\.currentTarget/);
  assert.match(source, /event\.preventDefault\(\)/);
  assert.match(source, /event\.stopPropagation\(\)/);
  assert.match(source, /closeQuickView\(\)/);
});

await test('product cards render media on one neutral square canvas', () => {
  const css = readFileSync('src/product-discovery/product-card.css', 'utf8');
  assert.match(css, /\.product-card__picture,[\s\S]*?aspect-ratio: var\(--layout-image-ratio\)/);
  assert.match(css, /\.product-card__picture,[\s\S]*?background: var\(--color-surface\)/);
  assert.match(
    css,
    /\.product-card__picture img[\s\S]*?object-fit: contain[\s\S]*?object-position: center/,
  );
});

await test('storefront typography uses the approved Readex Pro variable family', () => {
  const layout = readFileSync('app/layout.tsx', 'utf8');
  const tokens = readFileSync('src/ui/tokens.css', 'utf8');
  assert.match(layout, /@fontsource-variable\/readex-pro/);
  assert.match(tokens, /--font-body: 'Readex Pro Variable'/);
});
