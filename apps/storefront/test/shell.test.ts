import { STORE_PROFILE } from '../src/store/store-profile.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StorefrontShell } from '../src/shell/StorefrontShell.js';
import { CategoryContent, ProductContent } from '../src/CommerceDocument.js';
import { category, product } from './shell.fixture.js';

await test('shell supplies landmarks, early skip target and only verified route destinations', () => {
  const html = renderToStaticMarkup(createElement(StorefrontShell, { children: 'content' }));
  for (const tag of ['header', 'main', 'footer'])
    assert.equal((html.match(new RegExp('<' + tag + '\\b', 'g')) ?? []).length, 1);
  assert.doesNotMatch(html, /<h1\b|role="(?:dialog|menu)"/);
  assert.ok(html.indexOf('href="#main-content"') < html.indexOf('<header'));
  assert.match(html, /<main id="main-content" tabindex="-1"/);
  assert.match(html, /aria-label="دارومارکت، خانه"/);
  assert.match(html, /href="\/search\/discover"/);
  assert.doesNotMatch(html, /href="\/search\?sort=bestSelling"/);
  const desktopNav = html.match(/<nav class="shell-discovery-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(desktopNav);
  assert.match(desktopNav, /دسته‌بندی محصولات|مجله سلامت|پیگیری سفارش/);
  assert.doesNotMatch(desktopNav, /همه محصولات|پرفروش‌ترین‌ها/);
  assert.doesNotMatch(html, /<input[^>]+type="search"/);
  const destinations = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(
    new Set(destinations),
    new Set([
      '#main-content',
      '#footer-contact',
      '/',
      '/cart',
      '/account',
      '/account#orders',
      '/search',
      '/search/discover',
      '/categories',
      '/blog',
      '/brand/approved-horizontal.webp',
      '/icon.png',
      'mailto:info@daromarket.com',
      'tel:05143344359',
      'tel:+989337735451',
      STORE_PROFILE.directionsUrl.replaceAll('&', '&amp;'),
      'https://trustseal.enamad.ir/?id=57633&amp;Code=jBvEnopWwjrbhAHStPfd',
    ]),
  );
  assert.match(html, /class="shell-footer__trust-seal-media"/);
  assert.match(html, /src="\/trust\/enamad-production\.png"/);
  assert.doesNotMatch(html, /logo\.aspx/);
  assert.match(html, /alt="لوگوی نماد اعتماد الکترونیکی دارومارکت"/);
  assert.match(html, /<nav class="shell-mobile-nav" aria-label="ناوبری اصلی موبایل"/);
  assert.doesNotMatch(html, /class="shell-mobile-menu"/);
  assert.doesNotMatch(html, /admin|payment|foundation/);
});

await test('current Home state is server-known and never incorrectly marks Product or 404 as Home', () => {
  for (const path of ['/', '/product/', undefined]) {
    const html = renderToStaticMarkup(
      createElement(StorefrontShell, { currentPath: path, children: 'content' }),
    );
    assert.equal((html.match(/aria-current="page"/g) ?? []).length, path === '/' ? 2 : 0);
  }
});
await test('shell preserves page-owned headings, scoped ProductCard Toman and PDP behavior', () => {
  for (const content of [
    createElement(CategoryContent, { requestId: 'req-shell-test', data: category }),
    createElement(ProductContent, { data: product }),
  ]) {
    const html = renderToStaticMarkup(
      createElement(StorefrontShell, { currentPath: '/product/', children: content }),
    );
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
    assert.equal((html.match(/<main\b/g) ?? []).length, 1);
    assert.match(html, /ناموجود/);
  }
  const plp = renderToStaticMarkup(
    createElement(CategoryContent, { requestId: 'req-shell-test', data: category }),
  );
  assert.match(plp, /۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳/);
  assert.match(plp, /تومان/);
  assert.match(plp, /rel="next" href="\/category\/\?page=2"/);
  const pdp = renderToStaticMarkup(createElement(ProductContent, { data: product }));
  assert.match(pdp, /۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳/);
  assert.match(pdp, /تومان/);
  assert.doesNotMatch(pdp, /ریال/);
  assert.match(pdp, /متن اصلی محصول/);
  assert.match(pdp, /افزودن به سبد خرید/);
  assert.match(pdp, /<button[^>]*type="button"[^>]*disabled=""/);
});
