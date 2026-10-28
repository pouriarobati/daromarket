import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

await test('mobile search uses compact copy and icon-only submit layout', () => {
  const component = readFileSync('src/shell/HeaderSearch.tsx', 'utf8');
  const css = readFileSync('src/shell/shell.css', 'utf8');
  assert.match(component, /'جستجو در دارومارکت'/);
  assert.match(component, /href={destination}/);
  assert.match(
    css,
    /@media \(max-width: 39\.99rem\)[\s\S]*?\.shell-search[\s\S]*?grid-template-columns: minmax\(0, 1fr\) 3\.25rem/,
  );
  assert.match(css, /\.shell-search button svg[\s\S]*?display: block/);
});

await test('all viewport PLPs progressively load while retaining crawlable next links', () => {
  const source = readFileSync('src/product-discovery/ProgressiveProductGrid.tsx', 'utf8');
  assert.match(source, /IntersectionObserver/);
  assert.match(source, /primary=\{index === 0\}/);
  assert.match(source, /eagerMedia=\{index < 4\}/);
  assert.doesNotMatch(source, /max-width: 39\.99rem/);
  assert.match(source, /setAutoPaging\('IntersectionObserver' in window\)/);
  assert.match(source, /if \(!autoPaging \|\| loading \|\| error \|\| !hasNext\) return;/);
  assert.match(source, /rootMargin: '600px 0px'/);
  assert.match(source, /rel="next"/);
  assert.match(source, /progressive-pagination__sentinel/);
  const styles = readFileSync('src/product-discovery/progressive-product-grid.css', 'utf8');
  assert.match(source, /progressive-pagination--auto/);
  assert.match(source, /progressive-pagination--enhanced/);
  assert.match(styles, /progressive-pagination--enhanced \.progressive-pagination__secondary/);
  assert.match(styles, /progressive-pagination--auto:not\(\.progressive-pagination--error\)/);
  assert.match(styles, /Auto-loading on all viewports/);
  assert.match(
    styles,
    /progressive-pagination--auto:not\(\.progressive-pagination--error\)[\s\S]*?display: none/,
  );
  assert.match(source, /'IntersectionObserver' in window/);
});

await test('PLP keeps deterministic responsive product columns and a desktop filter rail', () => {
  const css = readFileSync('src/plp/plp.css', 'utf8');
  assert.match(
    css,
    /@media \(min-width: 64rem\)[\s\S]*?\.plp__workspace[\s\S]*?grid-template-columns: clamp\(14rem, 18vw, 16rem\) minmax\(0, 1fr\)/,
  );
  assert.match(
    css,
    /@media \(max-width: 63\.99rem\)[\s\S]*?\.plp__results > \.product-grid[\s\S]*?grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/,
  );
  assert.match(
    css,
    /@media \(max-width: 47\.99rem\)[\s\S]*?\.plp__results > \.product-grid[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/,
  );
  assert.match(css, /\.plp-filter-panel--desktop\s*\{\s*display: none;/);
  assert.match(
    css,
    /@media \(min-width: 64rem\)[\s\S]*?\.plp-filter-panel--desktop\s*\{\s*display: grid;/,
  );
  assert.match(
    css,
    /@media \(min-width: 64rem\)[\s\S]*?\.plp-filter-panel--mobile\s*\{\s*display: none;/,
  );
  assert.doesNotMatch(css, /\.plp-filter-panel:not\(\[open\]\)/);
});

await test('Quick PDP consumes the backdrop click before closing the modal', () => {
  const source = readFileSync('src/product-discovery/ProductQuickView.tsx', 'utf8');
  assert.match(source, /onClick=\{\(event\) => \{/);
  assert.match(source, /event\.target !== event\.currentTarget/);
  assert.match(source, /event\.preventDefault\(\)/);
  assert.match(source, /event\.stopPropagation\(\)/);
  assert.match(source, /closeQuickView\(\)/);
});

await test('Quick PDP keeps the approved target hierarchy and removes duplicated technical copy', () => {
  const source = readFileSync('src/product-discovery/ProductQuickView.tsx', 'utf8');
  const css = readFileSync('src/product-discovery/product-quick-view.css', 'utf8');

  assert.match(source, /product-quick-view__gallery-dots/);
  assert.match(source, /data-tone=\{labelTone\(label\.label\)\}/);
  assert.match(source, /نوع محصول\|فرم محصول\|سایز\|حجم\|وزن\|محل مصرف\|کد بهداشتی\|جنسیت مصرف/);
  assert.match(source, /const benefits =[\s\S]*?description\.slice\(1, 5\)/);
  assert.match(source, /const visibleTags = quickView\.tags\.slice\(0, 4\)/);
  assert.match(source, /data-promoted=\{offer\?\.promotion \? 'true' : 'false'\}/);
  assert.match(
    source,
    /product-quick-view__wishlist[\s\S]*?product-quick-view__close[\s\S]*?product-quick-view__scroll/,
  );
  assert.match(css, /grid-template-areas:\s*'price price'\s*'details cart'/);
  assert.match(css, /\.product-quick-view__body h2[\s\S]*?text-align: right/);
  assert.match(
    css,
    /\.product-quick-view__subtitle[\s\S]*?font-weight: var\(--weight-regular\)[\s\S]*?text-align: right/,
  );
  assert.match(
    css,
    /\.product-quick-view__labels > span,[\s\S]*?font-weight: var\(--weight-medium\)/,
  );
  assert.match(css, /\.product-quick-view__facts dt[\s\S]*?font-weight: var\(--weight-regular\)/);
  assert.match(css, /\.product-quick-view__facts dd[\s\S]*?font-weight: var\(--weight-semibold\)/);
  assert.match(
    css,
    /\.product-quick-view__price strong[\s\S]*?font-family: var\(--font-body\)[\s\S]*?font-variant-numeric: normal[\s\S]*?letter-spacing: normal/,
  );
  assert.match(css, /\.product-quick-view__price\[data-promoted='true'\] strong/);
  assert.match(css, /\.product-quick-view__details-link[\s\S]*?white-space: nowrap/);
  assert.match(
    css,
    /\.product-quick-view__picture,[\s\S]*?block-size: clamp\(15rem, 62vw, 19rem\)/,
  );
  assert.match(
    css,
    /\.product-quick-view__picture img[\s\S]*?inline-size: auto[\s\S]*?block-size: auto[\s\S]*?max-inline-size: 100%[\s\S]*?max-block-size: 100%[\s\S]*?min-inline-size: 0[\s\S]*?min-block-size: 0[\s\S]*?object-fit: contain/,
  );
  assert.doesNotMatch(
    css,
    /\.product-quick-view__picture img[\s\S]*?inline-size: min\(88%, 22rem\)/,
  );
  assert.match(
    css,
    /\.product-quick-view__close[\s\S]*?inline-size: 3\.05rem[\s\S]*?block-size: 3\.05rem/,
  );
  assert.match(css, /\.product-quick-view__actions \.cart-action--compact[\s\S]*?grid-area: cart/);
  assert.doesNotMatch(css, /#f56a28|#e94a18|#ef5b1e|#d94314|#fff5ef/);
});

await test('product cards render normalized media on one neutral square canvas', () => {
  const css = readFileSync('src/product-discovery/product-card.css', 'utf8');
  const tokens = readFileSync('src/ui/tokens.css', 'utf8');
  assert.match(tokens, /--color-product-media-canvas: #ffffff/);
  assert.match(css, /\.product-card__picture,[\s\S]*?aspect-ratio: var\(--layout-image-ratio\)/);
  assert.match(
    css,
    /\.product-card__picture,[\s\S]*?background: var\(--color-product-media-canvas\)/,
  );
  assert.match(css, /\.product-card__picture img[\s\S]*?padding: 0\.25rem/);
  assert.match(
    css,
    /\.product-card__picture img[\s\S]*?object-fit: contain[\s\S]*?object-position: center/,
  );
  assert.doesNotMatch(css, /--product-media-padding/);
});

await test('storefront loads only the self-hosted IRANSansXV font', () => {
  const layout = readFileSync('app/layout.tsx', 'utf8');
  const tokens = readFileSync('src/ui/tokens.css', 'utf8');
  assert.equal(existsSync('public/fonts/IRANSansXV.woff2'), true);
  assert.doesNotMatch(layout, /@fontsource-variable\/vazirmatn/);
  assert.doesNotMatch(layout, /@fontsource-variable\/readex-pro/);
  assert.match(tokens, /@font-face[\s\S]*?font-family: 'IRANSansXV'/);
  assert.match(tokens, /url\('\/fonts\/IRANSansXV\.woff2'\)/);
  assert.match(tokens, /font-weight: 100 900/);
  assert.doesNotMatch(tokens, /Vazirmatn|IRANSansXV\.woff'/);
  assert.doesNotMatch(tokens, /font-stretch:/);
  assert.match(tokens, /--font-body: 'IRANSansXV', Tahoma, Arial, system-ui, sans-serif/);
  assert.match(tokens, /--font-numeric: var\(--font-body\)/);
  assert.match(tokens, /--numeric-letter-spacing: normal/);
});
