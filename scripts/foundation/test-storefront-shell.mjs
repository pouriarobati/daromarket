// Tier 2: real production renderer/gateway with isolated test-only public DTO transport.
// No database, Admin, owner integration or production fixture route.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';
import {
  navigation,
  category,
  brand,
  product,
} from '../../apps/storefront/.test-build/test/shell.fixture.js';
import { root, assertRuntime, spawnCommand } from './process.mjs';
import { waitReady, closeChildren } from './applications.mjs';

assertRuntime();
const output = resolve(root, 'test-results/phase-06c');
const plpOutput = resolve(root, 'test-results/phase-06e');
const pdpOutput = resolve(root, 'test-results/phase-06f');
const homeOutput = resolve(root, 'test-results/phase-06g');
await mkdir(output, { recursive: true });
await mkdir(plpOutput, { recursive: true });
await mkdir(pdpOutput, { recursive: true });
await mkdir(homeOutput, { recursive: true });
let navigationFails = false;
let sitemapFails = false;
let emptyNavigation = false;
let emptyCategory = false;
const facetBrandId = '00000000-0000-4000-8000-000000000099';
const homepageNavigation = {
  ...navigation,
  categories: [
    navigation.categories[0],
    { id: 'category-2', name: 'مکمل‌های غذایی', path: '/category-2/', parentId: null },
    { id: 'category-3', name: 'مراقبت پوست', path: '/category-3/', parentId: null },
    { id: 'category-4', name: 'بهداشت شخصی', path: '/category-4/', parentId: null },
    { id: 'category-5', name: 'تجهیزات سلامت', path: '/category-5/', parentId: null },
  ],
  brands: [
    navigation.brands[0],
    { id: 'brand-2', name: 'برند دوم', path: '/brand-2/' },
    { id: 'brand-3', name: 'برند سوم', path: '/brand-3/' },
    { id: 'brand-4', name: 'برند چهارم', path: '/brand-4/' },
    { id: 'brand-5', name: 'برند پنجم', path: '/brand-5/' },
  ],
};
const requests = [];
const api = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  requests.push(url.pathname + url.search);
  let status = 200;
  let body;
  if (url.pathname.endsWith('/navigation')) {
    status = navigationFails ? 503 : 200;
    body = emptyNavigation
      ? { ...homepageNavigation, categories: [], brands: [] }
      : homepageNavigation;
  } else if (url.pathname.endsWith('/seo/sitemap/summary')) {
    status = sitemapFails ? 503 : 200;
    body = {
      counts: { product: 2, category: 1, brand: 1 },
      evaluatedAt: navigation.evaluatedAt,
    };
  } else if (url.pathname.endsWith('/seo/sitemap/routes')) {
    const kind = url.searchParams.get('kind');
    const page = Number(url.searchParams.get('page') ?? 1);
    const paths = {
      product: ['/product/', '/product-2/'],
      category: ['/category/'],
      brand: ['/brand/'],
    };
    if (sitemapFails) status = 503;
    else if (!kind || !(kind in paths) || page !== 1) status = 404;
    else {
      const items = paths[kind].map((path) => ({ path }));
      body = {
        kind,
        items,
        pageInfo: { page: 1, pageSize: 10000, total: items.length, pageCount: 1 },
        evaluatedAt: navigation.evaluatedAt,
      };
    }
  } else if (url.pathname.endsWith('/health/live')) body = { status: 'ok' };
  else if (url.pathname.endsWith('/storefront/route')) {
    const path = url.searchParams.get('path');
    const kind =
      path === '/category/'
        ? 'category'
        : path === '/brand/'
          ? 'brand'
          : path === '/product/'
            ? 'product'
            : null;
    if (kind) body = { kind, resourceId: kind };
    else if (path === '/old-product/') body = { kind: 'redirect', redirectPath: '/product/' };
    else status = path === '/outage/' ? 503 : 404;
  } else if (url.pathname.endsWith('/products/product')) body = product;
  else if (url.pathname.endsWith('/categories/category/page')) {
    const page = Number(url.searchParams.get('page') ?? 1);
    const sort = url.searchParams.get('sort') ?? '';
    const brandId = url.searchParams.get('brandId') ?? '';
    if (
      page > 2 ||
      (sort && !['priceAsc', 'priceDesc'].includes(sort)) ||
      (brandId && brandId !== facetBrandId)
    )
      status = 404;
    else {
      const query = new URLSearchParams();
      if (brandId) query.set('brandId', brandId);
      if (sort) query.set('sort', sort);
      if (page > 1) query.set('page', String(page));
      body = {
        ...category,
        brandFacet: {
          values: [{ brandId: facetBrandId, name: 'برند فیلتر', count: 2 }],
        },
        items: emptyCategory ? [] : category.items,
        pageInfo: emptyCategory
          ? { ...category.pageInfo, page: 1, total: 0, pageCount: 0 }
          : { ...category.pageInfo, page },
        seo: {
          ...category.seo,
          canonicalPath: '/category/' + (query.size ? '?' + query.toString() : ''),
          indexable: brandId || sort ? false : category.seo.indexable,
        },
      };
    }
  } else if (url.pathname.endsWith('/brands/brand/page')) {
    const page = Number(url.searchParams.get('page') ?? 1);
    const sort = url.searchParams.get('sort') ?? '';
    if (page > 2 || (sort && !['priceAsc', 'priceDesc'].includes(sort))) status = 404;
    else {
      const query = new URLSearchParams();
      if (sort) query.set('sort', sort);
      if (page > 1) query.set('page', String(page));
      body = {
        ...brand,
        pageInfo: { ...brand.pageInfo, page },
        seo: {
          ...brand.seo,
          canonicalPath: '/brand/' + (query.size ? '?' + query.toString() : ''),
          indexable: sort ? false : brand.seo.indexable,
        },
      };
    }
  } else status = 404;
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(
    JSON.stringify(
      status >= 400 ? { code: status === 404 ? 'NotFound' : 'ServiceUnavailable' } : body,
    ),
  );
});
api.listen(0, '127.0.0.1');
await once(api, 'listening');
async function freePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  await new Promise((done) => server.close(done));
  return port;
}
const port = await freePort();
let internalPort = await freePort();
while (internalPort === port) internalPort = await freePort();
const origin = `http://127.0.0.1:${port}`;
const inherited = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/^(DARO_|VITE_|NEXT_PUBLIC_)/.test(key)),
);
const child = spawnCommand(process.execPath, ['scripts/foundation/serve-storefront.mjs'], {
  env: {
    ...inherited,
    NODE_ENV: 'production',
    DARO_ENV: 'test',
    PORT: String(port),
    HOSTNAME: '127.0.0.1',
    DARO_STOREFRONT_INTERNAL_PORT: String(internalPort),
    DARO_API_ORIGIN: `http://127.0.0.1:${api.address().port}`,
    DARO_PUBLIC_ORIGIN: origin,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
// Output contains fixture data only; cap it and report only on failure.
let logs = '';
for (const stream of [child.stdout, child.stderr])
  stream.on('data', (data) => {
    logs = (logs + data).slice(-10000);
  });
let browser;
const channel = process.argv.find((value) => value.startsWith('--channel='))?.slice(10);
if (channel && !['chrome', 'msedge'].includes(channel))
  throw new Error('Unsupported browser channel');
const require = createRequire(import.meta.url);
const evidence = {
  channel: channel ?? 'pinned Chromium',
  playwright: require('@playwright/test/package.json').version,
  viewports: [],
  plpViewports: [],
  pdpViewports: [],
  homeViewports: [],
  checks: [],
};
try {
  await waitReady(origin, [child]);

  let seoResponse = await fetch(origin + '/robots.txt');
  assert.equal(seoResponse.status, 200);
  assert.match(seoResponse.headers.get('content-type') ?? '', /text\/plain/);
  assert.equal(seoResponse.headers.get('cache-control'), 'no-store');
  let seoText = await seoResponse.text();
  assert.ok(seoText.includes('Sitemap: ' + origin + '/sitemap.xml'));
  assert.doesNotMatch(seoText, /Disallow:/);

  seoResponse = await fetch(origin + '/sitemap_index.xml', { redirect: 'manual' });
  assert.equal(seoResponse.status, 308);
  assert.equal(seoResponse.headers.get('location'), origin + '/sitemap.xml');
  assert.equal(seoResponse.headers.get('cache-control'), 'no-store');

  seoResponse = await fetch(origin + '/sitemap.xml');
  assert.equal(seoResponse.status, 200);
  assert.match(seoResponse.headers.get('content-type') ?? '', /application\/xml/);
  assert.equal(seoResponse.headers.get('cache-control'), 'no-store');
  seoText = await seoResponse.text();
  for (const sitemapPath of ['/sitemaps/product/1', '/sitemaps/category/1', '/sitemaps/brand/1'])
    assert.ok(seoText.includes(origin + sitemapPath));
  assert.doesNotMatch(seoText, /search|lastmod/);

  seoResponse = await fetch(origin + '/sitemaps/product/1');
  assert.equal(seoResponse.status, 200);
  assert.match(seoResponse.headers.get('content-type') ?? '', /application\/xml/);
  seoText = await seoResponse.text();
  assert.ok(seoText.includes(origin + '/product/'));
  assert.ok(seoText.includes(origin + '/product-2/'));
  assert.doesNotMatch(seoText, /lastmod/);
  assert.equal((await fetch(origin + '/sitemaps/search/1')).status, 404);
  assert.equal((await fetch(origin + '/sitemaps/product/2')).status, 404);

  sitemapFails = true;
  seoResponse = await fetch(origin + '/sitemap.xml');
  assert.equal(seoResponse.status, 503);
  assert.equal(seoResponse.headers.get('cache-control'), 'no-store');
  assert.ok(Number(seoResponse.headers.get('retry-after')) > 0);
  sitemapFails = false;
  evidence.checks.push(
    'robots/sitemap routes use canonical host, current API membership, deterministic partitions, no-store and outage-safe 503',
  );

  browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
  evidence.browser = browser.version();
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const path of ['/', '/category/', '/brand/', '/product/', '/foundation/', '/missing/']) {
    const response = await page.goto(origin + path);
    assert.equal(response.status(), path === '/missing/' ? 404 : 200, path);
    for (const role of ['banner', 'main', 'contentinfo'])
      assert.equal(await page.getByRole(role).count(), 1, path + ' ' + role);
    assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1);
    assert.equal(await page.locator('.shell-header h1, .shell-footer h1').count(), 0);
    assert.equal(
      await page.getByRole('navigation', { name: 'راهبری اصلی', exact: true }).count(),
      1,
    );
    const hrefs = await page
      .locator('header a, footer a')
      .evaluateAll((links) => links.map((a) => a.getAttribute('href')));
    const verifiedShellDestinations = new Set([
      '/',
      '/#categories',
      '/search',
      '/cart',
      '/account',
      '/account#orders',
      '#footer-contact',
      'mailto:info@daromarket.com',
      'tel:+985143344359',
      'tel:+989337735451',
      'https://trustseal.enamad.ir/?id=57633&Code=jBvEnopWwjrbhAHStPfd',
    ]);
    assert.ok(hrefs.every((href) => verifiedShellDestinations.has(href)));
    assert.equal(await page.locator('header [aria-current=page]').count(), path === '/' ? 1 : 0);
    if (path === '/product/') {
      const mainText = await page.locator('main').innerText();
      assert.match(mainText, /۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳.*تومان/s);
      assert.doesNotMatch(mainText, /ریال/);
      assert.match(mainText, /ناموجود/);
      assert.match(mainText, /متن اصلی محصول/);
      assert.match(mainText, /خرید آنلاین برای این محصول در این مرحله فعال نیست/);
      assert.equal(await page.locator('.pdp button').count(), 0);
      assert.doesNotMatch(mainText, /افزودن به سبد|تعداد|خرید اکنون/);
      assert.equal(await page.locator('.pdp__media-placeholder').count(), 1);
      assert.equal(
        await page.locator('link[rel=canonical]').getAttribute('href'),
        origin + '/product/',
      );
      const json = JSON.parse(
        await page.locator('script[type="application/ld+json"]').textContent(),
      );
      assert.deepEqual(json, product.structuredData[0]);
    }
    if (path === '/foundation/')
      assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  }

  await page.goto(origin + '/');
  assert.equal(
    await page.locator('.home__category-link').count(),
    homepageNavigation.categories.length,
  );
  assert.deepEqual(
    await page
      .locator('.home__category-link')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href'))),
    homepageNavigation.categories.map((item) => item.path),
  );
  assert.equal(await page.locator('.home__brand-link').count(), homepageNavigation.brands.length);
  assert.deepEqual(
    await page
      .locator('.home__brand-link')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href'))),
    homepageNavigation.brands.map((item) => item.path),
  );
  assert.equal(await page.getByRole('heading', { level: 1, name: 'دارومارکت' }).count(), 1);
  assert.equal(await page.getByRole('heading', { level: 2, name: 'دسته‌بندی محصولات' }).count(), 1);
  assert.equal(await page.getByRole('heading', { level: 2, name: 'برندها' }).count(), 1);
  assert.equal(await page.locator('.home button, .home input, .home .product-card').count(), 0);
  assert.doesNotMatch(
    await page.locator('main').innerText(),
    /پرفروش|جدیدترین|کمپین|تخفیف|داروساز|مجوز|سبد خرید/,
  );

  for (const [width, height, columns] of [
    [320, 800, 1],
    [390, 844, 2],
    [768, 1024, 3],
    [1024, 900, 4],
    [1280, 900, 5],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin + '/');
    const homeGeometry = await page.evaluate(() => {
      const categoryGrid = document.querySelector('.home__category-grid');
      const brandGrid = document.querySelector('.home__brand-grid');
      const links = [...document.querySelectorAll('.home__category-link, .home__brand-link')];
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        categoryColumns: getComputedStyle(categoryGrid).gridTemplateColumns.split(' ').length,
        brandColumns: getComputedStyle(brandGrid).gridTemplateColumns.split(' ').length,
        targets: links.map((link) => {
          const rect = link.getBoundingClientRect();
          return { width: rect.width, height: rect.height, x: rect.x, right: rect.right };
        }),
      };
    });
    assert.equal(homeGeometry.overflow, false, `Home overflow ${width}px`);
    assert.equal(homeGeometry.categoryColumns, columns, `Home Category columns ${width}px`);
    assert.equal(homeGeometry.brandColumns, columns, `Home Brand columns ${width}px`);
    assert.ok(
      homeGeometry.targets.every(
        (target) =>
          target.width >= 44 && target.height >= 44 && target.x >= 0 && target.right <= width,
      ),
      `Home target ${width}px`,
    );
    evidence.homeViewports.push({ width, height, ...homeGeometry });
    if ([390, 1280].includes(width))
      await page.screenshot({ path: resolve(homeOutput, `home-${width}.png`), fullPage: true });
  }
  evidence.checks.push(
    'Homepage uses API-ordered Category and Brand anchors only; 320/390/768/1024/1280 reflows both grids 1/2/3/4/5 columns with no horizontal overflow and 44px targets',
  );

  await page.goto(origin + '/category/');
  assert.match(await page.locator('main').innerText(), /۲ محصول/);
  assert.match(await page.locator('.plp__page').innerText(), /صفحه ۱ از ۲/);
  assert.equal(
    await page.locator('.plp__pagination a[rel=next]').getAttribute('href'),
    '/category/?page=2',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/category/',
  );

  await page.goto(origin + '/category/?page=2');
  assert.match(await page.locator('.plp__page').innerText(), /صفحه ۲ از ۲/);
  assert.equal(
    await page.locator('.plp__pagination a[rel=prev]').getAttribute('href'),
    '/category/',
  );
  assert.equal(await page.locator('.plp__pagination a[rel=next]').count(), 0);
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/category/?page=2',
  );

  await page.goto(origin + '/category/?sort=priceAsc');
  assert.equal(await page.getByRole('navigation', { name: 'مرتب‌سازی محصولات' }).count(), 1);
  assert.equal(
    await page
      .getByRole('navigation', { name: 'مرتب‌سازی محصولات' })
      .locator('[aria-current=true]')
      .innerText(),
    'قیمت: کم به زیاد',
  );
  assert.equal(
    await page.locator('.plp__pagination a[rel=next]').getAttribute('href'),
    '/category/?sort=priceAsc&page=2',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/category/?sort=priceAsc',
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);

  await page.goto(origin + '/category/?sort=priceDesc&page=2');
  assert.equal(
    await page.locator('.plp__pagination a[rel=prev]').getAttribute('href'),
    '/category/?sort=priceDesc',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/category/?sort=priceDesc&page=2',
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  assert.equal((await page.goto(origin + '/category/?sort=invalid')).status(), 404);
  assert.equal((await page.goto(origin + '/product/?sort=priceAsc')).status(), 404);

  await page.goto(origin + '/category/?brandId=' + facetBrandId + '&sort=priceAsc');
  assert.equal(await page.getByRole('navigation', { name: 'فیلتر برند' }).count(), 1);
  assert.match(await page.locator('.brand-facet > summary').innerText(), /برند فیلتر/);
  assert.match(
    await page
      .getByRole('navigation', { name: 'فیلتر برند' })
      .locator('[aria-current=true]')
      .innerText(),
    /برند فیلتر.*۲/,
  );
  assert.equal(
    await page.getByRole('link', { name: 'حذف فیلتر برند' }).getAttribute('href'),
    '/category/?sort=priceAsc',
  );
  assert.equal(
    await page.locator('.plp__pagination a[rel=next]').getAttribute('href'),
    '/category/?brandId=' + facetBrandId + '&sort=priceAsc&page=2',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/category/?brandId=' + facetBrandId + '&sort=priceAsc',
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  assert.equal((await page.goto(origin + '/category/?brandId=invalid')).status(), 404);
  assert.equal((await page.goto(origin + '/product/?brandId=' + facetBrandId)).status(), 404);

  await page.goto(origin + '/brand/');
  assert.equal(await page.getByRole('heading', { level: 1, name: 'برند آزمایشی' }).count(), 1);
  assert.match(await page.locator('main').innerText(), /۲ محصول/);
  assert.equal(await page.locator('.product-card').count(), brand.items.length);
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), origin + '/brand/');
  assert.equal(
    await page.locator('.plp__pagination a[rel=next]').getAttribute('href'),
    '/brand/?page=2',
  );

  await page.goto(origin + '/brand/?sort=priceAsc');
  assert.equal(
    await page
      .getByRole('navigation', { name: 'مرتب‌سازی محصولات' })
      .locator('[aria-current=true]')
      .innerText(),
    'قیمت: کم به زیاد',
  );
  assert.equal(
    await page.locator('.plp__pagination a[rel=next]').getAttribute('href'),
    '/brand/?sort=priceAsc&page=2',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/brand/?sort=priceAsc',
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);

  await page.goto(origin + '/brand/?sort=priceDesc&page=2');
  assert.equal(
    await page.locator('.plp__pagination a[rel=prev]').getAttribute('href'),
    '/brand/?sort=priceDesc',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/brand/?sort=priceDesc&page=2',
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  assert.equal((await page.goto(origin + '/brand/?sort=invalid')).status(), 404);

  emptyCategory = true;
  await page.goto(origin + '/category/');
  assert.match(await page.locator('main').innerText(), /۰ محصول/);
  assert.equal(await page.getByRole('heading', { name: 'محصولی برای نمایش نیست' }).count(), 1);
  assert.equal(await page.locator('.product-grid').count(), 0);
  assert.equal(await page.getByRole('navigation', { name: 'صفحه‌بندی' }).count(), 0);
  emptyCategory = false;

  evidence.checks.push(
    'Built Home/PLP/PDP/technical/404: one main/H1, named landmarks, real anchors, server-known current state, exact Toman/zero stock, canonical and JSON-LD parity, technical noindex',
    'PLP page 1/2 localized count and pagination, per-page canonical, explicit current page, and successful empty state',
  );
  // Exercise native links and focus with JS disabled as well as normal rendering.
  const noJs = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const plain = await noJs.newPage();
  await plain.goto(origin + '/product/');
  await plain
    .getByRole('navigation', { name: 'راهبری اصلی', exact: true })
    .getByRole('link', { name: 'دسته‌بندی‌ها' })
    .click();
  assert.equal(new URL(plain.url()).hash, '#categories');
  assert.equal(await plain.locator('#categories a').first().getAttribute('href'), '/category/');
  await plain.locator('#categories a').first().click();
  assert.equal(new URL(plain.url()).pathname, '/category/');
  await plain.goto(origin + '/');
  assert.equal(await plain.locator('.home__brand-link').first().getAttribute('href'), '/brand/');
  await plain.locator('.home__brand-link').first().click();
  assert.equal(new URL(plain.url()).pathname, '/brand/');
  await noJs.close();

  for (const [width, height] of [
    [320, 800],
    [390, 844],
    [768, 1024],
    [1024, 900],
    [1280, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin + '/category/');
    const plpGeometry = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      targets: [
        ...document.querySelectorAll(
          '.brand-facet > summary, .discovery-sort a, .discovery-sort [aria-current=true], .plp__pagination a',
        ),
      ].map((link) => {
        const rect = link.getBoundingClientRect();
        return { width: rect.width, height: rect.height, x: rect.x, right: rect.right };
      }),
    }));
    assert.equal(plpGeometry.overflow, false, `PLP overflow ${width}px`);
    assert.ok(
      plpGeometry.targets.every(
        (target) =>
          target.width >= 44 && target.height >= 44 && target.x >= 0 && target.right <= width,
      ),
      `PLP sort/pagination target ${width}px`,
    );
    evidence.plpViewports.push({ width, height, ...plpGeometry });
    if ([390, 1280].includes(width))
      await page.screenshot({ path: resolve(plpOutput, `plp-${width}.png`), fullPage: true });
  }
  evidence.checks.push(
    'PLP 320/390/768/1024/1280: no horizontal overflow and visible pagination targets remain at least 44px',
  );

  for (const [width, height] of [
    [320, 800],
    [390, 844],
    [768, 1024],
    [1023, 900],
    [1024, 900],
    [1280, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin + '/product/');
    const pdpGeometry = await page.evaluate(() => {
      const core = document.querySelector('.pdp__core');
      const media = document.querySelector('.pdp__picture, .pdp__media-placeholder');
      const price = document.querySelector('.pdp__price strong');
      const mediaRect = media.getBoundingClientRect();
      const priceRect = price.getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        columns: getComputedStyle(core).gridTemplateColumns.split(' ').length,
        mediaDelta: Math.abs(mediaRect.width - mediaRect.height),
        mediaWidth: mediaRect.width,
        priceWidth: priceRect.width,
        priceWrap: getComputedStyle(price).overflowWrap,
      };
    });
    assert.equal(pdpGeometry.overflow, false, `PDP overflow ${width}px`);
    assert.equal(pdpGeometry.columns, width < 1024 ? 1 : 2, `PDP columns ${width}px`);
    assert.ok(pdpGeometry.mediaWidth > 0 && pdpGeometry.mediaDelta < 1, `PDP media ${width}px`);
    assert.ok(pdpGeometry.priceWidth > 0, `PDP price ${width}px`);
    evidence.pdpViewports.push({ width, height, ...pdpGeometry });
    if ([390, 1280].includes(width))
      await page.screenshot({ path: resolve(pdpOutput, `pdp-${width}.png`), fullPage: true });
  }
  evidence.checks.push(
    'PDP 320/390/768/1023/1024/1280: one-to-two-column 64rem boundary, no horizontal overflow, stable square media and visible large exact price',
  );

  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(origin + '/product/');
  await page.addStyleTag({
    content:
      'html { font-size:200%; } body { line-height:1.5; } * { letter-spacing:.12em !important; word-spacing:.16em !important; }',
  });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  assert.equal(
    await page
      .locator('.pdp__core')
      .evaluate((core) => getComputedStyle(core).gridTemplateColumns.split(' ').length),
    1,
  );
  assert.equal(
    await page.locator('.pdp__price bdi').evaluate((value) => getComputedStyle(value).overflowWrap),
    'anywhere',
  );
  await page.screenshot({ path: resolve(pdpOutput, 'pdp-320-text-200.png'), fullPage: true });
  evidence.checks.push(
    'PDP 320px with 200% text/increased spacing keeps one-column reflow, exact price wrapping and no horizontal overflow',
  );

  for (const [width, height] of [
    [320, 800],
    [390, 844],
    [767, 900],
    [768, 1024],
    [769, 900],
    [844, 390],
    [1023, 900],
    [1024, 900],
    [1025, 900],
    [1279, 900],
    [1280, 900],
    [1281, 900],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin + '/product/');
    const geometry = await page.evaluate(() => {
      const box = (el) => {
        const r = el.getBoundingClientRect();
        return {
          x: r.x,
          y: r.y,
          width: r.width,
          height: r.height,
          right: r.right,
          bottom: r.bottom,
        };
      };
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        header: box(document.querySelector('header')),
        main: box(document.querySelector('main')),
        footer: box(document.querySelector('footer')),
        brand: box(document.querySelector('.shell-brand')),
        links: [...document.querySelectorAll('header nav a, footer a')].map(box),
        navDisplay: getComputedStyle(document.querySelector('header ul')).display,
        gutter: getComputedStyle(document.querySelector('.shell-identity')).paddingInlineStart,
      };
    });
    assert.equal(geometry.overflow, false, String(width));
    assert.equal(geometry.navDisplay, width < 1024 ? 'grid' : 'flex');
    assert.ok(geometry.brand.width >= 44 && geometry.brand.height >= 44);
    assert.ok(
      geometry.links.every((r) => r.width >= 44 && r.height >= 44 && r.x >= 0 && r.right <= width),
    );
    assert.ok(geometry.links[0].x > geometry.links[1].x, 'RTL visual order matches DOM');
    assert.ok(geometry.links[0].x >= geometry.links[1].right, 'Header targets do not overlap');
    assert.ok(
      geometry.main.y >= geometry.header.bottom && geometry.footer.y >= geometry.main.bottom - 1,
    );
    // Native first Tab, Enter skip and subsequent Tab must bypass all header links.
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').getAttribute('href'), '#main-content');
    const skip = await page.locator(':focus').boundingBox();
    assert.ok(skip.y >= 0 && skip.height >= 44 && skip.width > 44);
    assert.equal(
      await page.locator(':focus').evaluate((el) => getComputedStyle(el).outlineWidth),
      '3px',
    );
    await page.keyboard.press('Enter');
    assert.equal(await page.locator(':focus').getAttribute('id'), 'main-content');
    await page.keyboard.press('Tab');
    assert.ok(await page.locator('main :focus').count());
    const focus = await page.locator(':focus').boundingBox();
    assert.ok(focus.y >= 0 && focus.y + focus.height <= height);
    evidence.viewports.push({ width, height, ...geometry });
    if ([390, 1280].includes(width)) {
      await page.goto(origin + '/product/');
      await page.screenshot({ path: resolve(output, `shell-${width}.png`), fullPage: true });
    }
  }
  evidence.checks.push(
    '13 viewports and 48/64/80rem edges: target sizes, no collisions/overflow, RTL order, footer/main geometry, keyboard skip focus and next Tab',
  );
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(origin + '/');
  await page.addStyleTag({
    content:
      'html { font-size:200%; } body { line-height:1.5; } p { margin-block-end:2em; } * { letter-spacing:0.12em !important; word-spacing:0.16em !important; }',
  });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  for (const selector of ['.home__category-grid', '.home__brand-grid']) {
    assert.equal(
      await page
        .locator(selector)
        .evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length),
      1,
      selector,
    );
  }
  await page.screenshot({ path: resolve(output, 'shell-320-text-200.png'), fullPage: true });
  await page.screenshot({ path: resolve(homeOutput, 'home-320-text-200.png'), fullPage: true });
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });
  await page.keyboard.press('Tab');
  assert.equal(
    await page.locator(':focus').evaluate((el) => getComputedStyle(el).outlineStyle),
    'solid',
  );
  assert.equal(
    await page.locator('.shell-header').evaluate((el) => getComputedStyle(el).animationName),
    'none',
  );
  evidence.accessibilityTree = await page.locator('body').ariaSnapshot();
  evidence.checks.push(
    'No-JS directory navigation; 320px plus 200% text/increased spacing; reduced motion and forced-colors focus; accessibility tree captured',
  );
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'none' });
  await page.goto(origin);
  const ratios = await page.locator('header a, footer a, footer p').evaluateAll((elements) => {
    const luminance = (color) => {
      const values = color
        .match(/[\d.]+/g)
        .slice(0, 3)
        .map(Number)
        .map((n) => {
          const c = n / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
      return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
    };
    return elements.map((element) => {
      let ancestor = element;
      let background;
      do {
        background = getComputedStyle(ancestor).backgroundColor;
        ancestor = ancestor.parentElement;
      } while (background === 'rgba(0, 0, 0, 0)' && ancestor);
      const values = [luminance(getComputedStyle(element).color), luminance(background)].sort(
        (a, b) => b - a,
      );
      return (values[0] + 0.05) / (values[1] + 0.05);
    });
  });
  assert.ok(ratios.every((ratio) => ratio >= 4.5));
  evidence.minimumShellTextContrast = Math.min(...ratios);
  evidence.checks.push(
    'Rendered brand, navigation, current-page and footer text contrast meets 4.5:1',
  );
  // Route/status contracts are verified through the unchanged production gateway.
  for (const [path, expected] of [
    ['/category/?page=2', 200],
    ['/category/?page=3', 404],
    ['/category/?page=0', 404],
    ['/category/?q=x', 404],
    ['/category/?selectedSkuId=00000000-0000-4000-8000-000000000000', 404],
    ['/product/?page=2', 404],
    ['/search/', 404],
    ['/cart/', 404],
    ['/account/', 404],
    ['/old-product/', 308],
    ['/outage/', 503],
  ]) {
    const response = await fetch(origin + path, { redirect: 'manual' });
    assert.equal(response.status, expected, path);
    if (expected === 308) assert.equal(response.headers.get('location'), '/product/');
    if (expected === 503) {
      assert.match(response.headers.get('cache-control'), /no-store/);
      assert.match(response.headers.get('x-robots-tag'), /noindex/);
    }
  }
  emptyNavigation = true;
  assert.match(await (await fetch(origin)).text(), /دسته‌بندی منتشرشده‌ای وجود ندارد/);
  emptyNavigation = false;
  navigationFails = true;
  const offset = requests.length;
  assert.equal((await fetch(origin + '/product/')).status, 200);
  assert.equal(
    requests.slice(offset).some((path) => path.endsWith('/navigation')),
    false,
  );
  assert.equal((await fetch(origin)).status, 503);
  evidence.checks.push(
    'Pagination/invalid query/alias/404/outage status; successful empty directory distinct from 503; navigation outage does not affect PDP or trigger shell fetch',
  );
  assert.deepEqual(errors, []);
  await writeFile(resolve(output, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
  const plpEvidence = {
    browser: evidence.browser,
    playwright: evidence.playwright,
    channel: evidence.channel,
    viewports: evidence.plpViewports,
    checks: evidence.checks.filter(
      (check) => check.startsWith('PLP') || check.startsWith('Pagination/invalid query'),
    ),
  };
  await writeFile(resolve(plpOutput, 'evidence.json'), JSON.stringify(plpEvidence, null, 2) + '\n');
  const pdpEvidence = {
    browser: evidence.browser,
    playwright: evidence.playwright,
    channel: evidence.channel,
    viewports: evidence.pdpViewports,
    checks: evidence.checks.filter(
      (check) =>
        check.startsWith('PDP') ||
        check.startsWith('Built Home/PLP/PDP') ||
        check.startsWith('Pagination/invalid query'),
    ),
  };
  await writeFile(resolve(pdpOutput, 'evidence.json'), JSON.stringify(pdpEvidence, null, 2) + '\n');
  const homeEvidence = {
    browser: evidence.browser,
    playwright: evidence.playwright,
    channel: evidence.channel,
    viewports: evidence.homeViewports,
    checks: evidence.checks.filter(
      (check) =>
        check.startsWith('Homepage') ||
        check.startsWith('No-JS directory navigation') ||
        check.startsWith('Pagination/invalid query'),
    ),
  };
  await writeFile(
    resolve(homeOutput, 'evidence.json'),
    JSON.stringify(homeEvidence, null, 2) + '\n',
  );
  console.log(
    `PASS: built Storefront shell, ${evidence.viewports.length} viewports, ${evidence.channel} ${evidence.browser}; evidence in test-results/phase-06c through phase-06g`,
  );
} catch (error) {
  console.error(logs);
  throw error;
} finally {
  await browser?.close();
  await closeChildren([child]);
  api.closeAllConnections();
  await new Promise((done) => api.close(done));
}
