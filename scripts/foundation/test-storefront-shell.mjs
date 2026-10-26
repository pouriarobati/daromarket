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
let homeFails = false;
let sitemapFails = false;
let emptyNavigation = false;
let emptyCategory = false;
const facetBrandId = '00000000-0000-4000-8000-000000000099';
const categoryPageTwoProduct = {
  ...category.items[0],
  id: 'product-2',
  title: 'محصول آزمایشی صفحه دوم',
  path: '/product-2/',
};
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
const emptyHomeSection = {
  products: [],
  banners: [],
  landings: [],
  brands: [],
  categories: [],
  collectionVisual: null,
};
const homePage = {
  evaluatedAt: navigation.evaluatedAt,
  sections: [
    {
      ...emptyHomeSection,
      sectionType: 'category_row',
      title: 'دسته‌بندی محصولات',
      categories: homepageNavigation.categories,
    },
    {
      ...emptyHomeSection,
      sectionType: 'brand_row',
      title: 'برندها',
      brands: homepageNavigation.brands,
    },
  ],
};
const requests = [];
const api = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  requests.push(url.pathname + url.search);
  let status = 200;
  let body;
  if (url.pathname.endsWith('/storefront/home')) {
    status = homeFails ? 503 : 200;
    body = emptyNavigation ? { ...homePage, sections: [] } : homePage;
  } else if (url.pathname.endsWith('/storefront/search/suggestions')) {
    const q = url.searchParams.get('q') ?? '';
    body = q.trim()
      ? {
          normalizedQuery: q.trim(),
          products: [
            {
              id: '00000000-0000-4000-8000-000000000201',
              label: 'محصول پیشنهادی',
              path: '/product/',
            },
          ],
          categories: [
            {
              id: '00000000-0000-4000-8000-000000000202',
              label: 'دسته پیشنهادی',
              path: '/category/',
            },
          ],
          brands: [
            {
              id: '00000000-0000-4000-8000-000000000203',
              label: 'برند پیشنهادی',
              path: '/brand/',
            },
          ],
        }
      : { normalizedQuery: '', products: [], categories: [], brands: [] };
  } else if (url.pathname.endsWith('/navigation')) {
    status = navigationFails ? 503 : 200;
    body = homepageNavigation;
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
  } else if (url.pathname.endsWith('/health/live') || url.pathname.endsWith('/health/ready'))
    body = { status: 'ok' };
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
    const minPriceIrr = url.searchParams.get('minPriceIrr') ?? '';
    const maxPriceIrr = url.searchParams.get('maxPriceIrr') ?? '';
    const availability = url.searchParams.get('availability') ?? '';
    if (
      page > 2 ||
      (sort && !['priceAsc', 'priceDesc'].includes(sort)) ||
      (brandId && brandId !== facetBrandId) ||
      (minPriceIrr && !/^[0-9]+$/.test(minPriceIrr)) ||
      (maxPriceIrr && !/^[0-9]+$/.test(maxPriceIrr)) ||
      (availability && availability !== 'inStock')
    )
      status = 404;
    else {
      const query = new URLSearchParams();
      if (brandId) query.set('brandId', brandId);
      if (minPriceIrr && BigInt(minPriceIrr) % 10n === 0n)
        query.set('minPriceToman', String(BigInt(minPriceIrr) / 10n));
      if (maxPriceIrr && BigInt(maxPriceIrr) % 10n === 0n)
        query.set('maxPriceToman', String(BigInt(maxPriceIrr) / 10n));
      if (availability) query.set('availability', availability);
      if (sort) query.set('sort', sort);
      if (page > 1) query.set('page', String(page));
      body = {
        ...category,
        brandFacet: {
          values: [{ brandId: facetBrandId, name: 'برند فیلتر', count: 2 }],
        },
        items: emptyCategory ? [] : page === 1 ? category.items : [categoryPageTwoProduct],
        pageInfo: emptyCategory
          ? { ...category.pageInfo, page: 1, total: 0, pageCount: 0 }
          : { ...category.pageInfo, page },
        seo: {
          ...category.seo,
          canonicalPath: '/category/' + (query.size ? '?' + query.toString() : ''),
          indexable:
            brandId || minPriceIrr || maxPriceIrr || availability || sort
              ? false
              : category.seo.indexable,
        },
      };
    }
  } else if (url.pathname.endsWith('/brands/brand/page')) {
    const page = Number(url.searchParams.get('page') ?? 1);
    const sort = url.searchParams.get('sort') ?? '';
    const minPriceIrr = url.searchParams.get('minPriceIrr') ?? '';
    const maxPriceIrr = url.searchParams.get('maxPriceIrr') ?? '';
    const availability = url.searchParams.get('availability') ?? '';
    if (
      page > 2 ||
      (sort && !['priceAsc', 'priceDesc'].includes(sort)) ||
      (minPriceIrr && !/^[0-9]+$/.test(minPriceIrr)) ||
      (maxPriceIrr && !/^[0-9]+$/.test(maxPriceIrr)) ||
      (availability && availability !== 'inStock')
    )
      status = 404;
    else {
      const query = new URLSearchParams();
      if (minPriceIrr && BigInt(minPriceIrr) % 10n === 0n)
        query.set('minPriceToman', String(BigInt(minPriceIrr) / 10n));
      if (maxPriceIrr && BigInt(maxPriceIrr) % 10n === 0n)
        query.set('maxPriceToman', String(BigInt(maxPriceIrr) / 10n));
      if (availability) query.set('availability', availability);
      if (sort) query.set('sort', sort);
      if (page > 1) query.set('page', String(page));
      body = {
        ...brand,
        pageInfo: { ...brand.pageInfo, page },
        seo: {
          ...brand.seo,
          canonicalPath: '/brand/' + (query.size ? '?' + query.toString() : ''),
          indexable:
            minPriceIrr || maxPriceIrr || availability || sort ? false : brand.seo.indexable,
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
  assert.equal(seoText, 'User-agent: *\nDisallow: /\n');

  seoResponse = await fetch(origin + '/sitemap_index.xml', { redirect: 'manual' });
  assert.equal(seoResponse.status, 308);
  assert.equal(seoResponse.headers.get('location'), origin + '/sitemap.xml');
  assert.equal(seoResponse.headers.get('cache-control'), 'no-store');

  seoResponse = await fetch(origin + '/sitemap.xml');
  assert.equal(seoResponse.status, 200);
  assert.match(seoResponse.headers.get('content-type') ?? '', /application\/xml/);
  assert.equal(seoResponse.headers.get('cache-control'), 'no-store');
  seoText = await seoResponse.text();
  for (const sitemapPath of ['/sitemaps/product/1/', '/sitemaps/category/1/', '/sitemaps/brand/1/'])
    assert.ok(seoText.includes(origin + sitemapPath));
  assert.doesNotMatch(seoText, /search|lastmod/);

  seoResponse = await fetch(origin + '/sitemaps/product/1/');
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
    'test-environment robots stays fail-closed with Disallow; sitemap routes still use canonical host/current API membership, deterministic partitions, no-store and outage-safe 503',
  );

  browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
  evidence.browser = browser.version();
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const gotoPage = async (url) => {
    const response = await page.goto(url);
    if (response.status() < 500) {
      await page.locator('.shell-header').waitFor();
      await page.locator('#main-content').waitFor();
      await page.locator('.shell-footer').waitFor();
    }
    return response;
  };
  const expectNotFound = async (url) => {
    const response = await gotoPage(url);
    assert.ok(
      [200, 404].includes(response.status()),
      `Unexpected not-found status ${response.status()} for ${url}`,
    );
    assert.match(await page.locator('#main-content').innerText(), /صفحه پیدا نشد/);
    const robots = await page
      .locator('meta[name=robots]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('content') ?? ''));
    assert.ok(robots.some((content) => /noindex/.test(content)));
  };
  const addNonceStyle = async (content) => {
    const nonce = await page.evaluate(() => document.querySelector('[nonce]')?.nonce ?? '');
    assert.ok(nonce, 'Expected CSP nonce on rendered Storefront document');
    await page.evaluate(
      ({ nonce, content }) => {
        const style = document.createElement('style');
        style.nonce = nonce;
        style.textContent = content;
        document.head.append(style);
      },
      { nonce, content },
    );
  };
  for (const path of ['/', '/category/', '/brand/', '/product/', '/foundation/', '/missing/']) {
    const response = await gotoPage(origin + path);
    if (path === '/missing/') {
      assert.ok([200, 404].includes(response.status()), path);
      assert.match(await page.locator('#main-content').innerText(), /صفحه پیدا نشد/);
    } else {
      assert.equal(response.status(), 200, path);
    }
    for (const role of ['banner', 'main', 'contentinfo'])
      assert.equal(await page.getByRole(role).count(), 1, path + ' ' + role);
    if (path === '/foundation/')
      await page.getByRole('heading', { level: 1, name: 'Daromarket foundation' }).waitFor();
    assert.equal(
      await page.getByRole('heading', { level: 1 }).count(),
      path === '/' ? 0 : 1,
      path + ' h1',
    );
    assert.equal(await page.locator('.shell-header h1, .shell-footer h1').count(), 0);
    assert.equal(
      await page.getByRole('navigation', { name: 'راهبری محصولات', exact: true }).count(),
      1,
    );
    assert.equal(
      await page.getByRole('navigation', { name: 'حساب و خرید', exact: true }).count(),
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
      assert.match(mainText, /این محصول در حال حاضر موجود نیست/);
      assert.equal(await page.locator('.pdp button').count(), 1);
      assert.equal(await page.locator('.pdp button:disabled').count(), 1);
      assert.match(mainText, /افزودن به سبد خرید/);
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

  await gotoPage(origin + '/');
  const autocompleteRequestOffset = requests.length;
  const searchInput = page.getByRole('combobox', { name: 'جستجوی محصولات' });
  await searchInput.fill('مح');
  const suggestionList = page.getByRole('listbox', { name: 'پیشنهادهای جستجو' });
  await suggestionList.waitFor();
  await page.getByRole('option', { name: 'محصول پیشنهادی' }).waitFor();
  assert.equal(await searchInput.getAttribute('aria-expanded'), 'true');
  assert.equal(await page.getByRole('option').count(), 3);
  assert.match(await suggestionList.innerText(), /محصولات.*دسته‌بندی‌ها.*برندها/s);
  assert.doesNotMatch(await suggestionList.innerText(), /تومان|ریال|موجود/);
  assert.ok(
    requests
      .slice(autocompleteRequestOffset)
      .some((value) => value.includes('/storefront/search/suggestions?q=')),
  );
  assert.equal(
    requests
      .slice(autocompleteRequestOffset)
      .some((value) => value.includes('/storefront/search/event')),
    false,
  );
  await searchInput.press('ArrowDown');
  const activeSuggestionId = await searchInput.getAttribute('aria-activedescendant');
  assert.ok(activeSuggestionId);
  assert.equal(await page.locator('#' + activeSuggestionId).getAttribute('aria-selected'), 'true');
  await searchInput.press('Enter');
  await page.waitForURL(origin + '/product/');
  assert.match(await page.locator('main').innerText(), /محصول آزمایشی/);

  await gotoPage(origin + '/');
  await page.getByRole('combobox', { name: 'جستجوی محصولات' }).fill('مح');
  await page.getByRole('listbox', { name: 'پیشنهادهای جستجو' }).waitFor();
  await page.getByRole('combobox', { name: 'جستجوی محصولات' }).press('Escape');
  assert.equal(await page.getByRole('listbox', { name: 'پیشنهادهای جستجو' }).count(), 0);
  evidence.checks.push(
    'Header search autocomplete: debounced first-party Product/Category/Brand suggestions, canonical anchors, keyboard active-descendant/Enter selection, Escape dismissal, no price/stock authority and no raw-query analytics event',
  );

  await gotoPage(origin + '/');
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
  assert.equal(await page.getByRole('heading', { level: 1 }).count(), 0);
  assert.equal(await page.getByRole('heading', { level: 2, name: 'دسته‌بندی محصولات' }).count(), 1);
  assert.equal(await page.getByRole('heading', { level: 2, name: 'برندها' }).count(), 1);
  assert.equal(await page.locator('.home button, .home input, .home .product-card').count(), 0);
  assert.doesNotMatch(
    await page.locator('main').innerText(),
    /پرفروش|جدیدترین|کمپین|تخفیف|داروساز|مجوز|سبد خرید/,
  );

  for (const [width, height, categoryColumns] of [
    [320, 800, null],
    [375, 812, null],
    [390, 844, null],
    [430, 932, null],
    [768, 1024, 3],
    [1024, 900, 4],
    [1280, 900, 4],
    [1440, 900, 5],
    [1920, 1080, 5],
  ]) {
    await page.setViewportSize({ width, height });
    await gotoPage(origin + '/');
    const homeGeometry = await page.evaluate(() => {
      const categoryGrid = document.querySelector('.home__category-grid');
      const brandGrid = document.querySelector('.home__brand-grid');
      const categoryStyle = getComputedStyle(categoryGrid);
      const brandStyle = getComputedStyle(brandGrid);
      const links = [...document.querySelectorAll('.home__category-link, .home__brand-link')];
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        categoryDisplay: categoryStyle.display,
        categoryColumns:
          categoryStyle.display === 'grid'
            ? categoryStyle.gridTemplateColumns.split(' ').filter(Boolean).length
            : null,
        brandDisplay: brandStyle.display,
        targets: links.map((link) => {
          const rect = link.getBoundingClientRect();
          return { width: rect.width, height: rect.height, x: rect.x, right: rect.right };
        }),
      };
    });
    assert.equal(homeGeometry.overflow, false, `Home overflow ${width}px`);
    assert.equal(
      homeGeometry.categoryDisplay,
      categoryColumns === null ? 'flex' : 'grid',
      `Home Category layout ${width}px`,
    );
    if (categoryColumns !== null)
      assert.equal(
        homeGeometry.categoryColumns,
        categoryColumns,
        `Home Category columns ${width}px`,
      );
    assert.equal(homeGeometry.brandDisplay, 'flex', `Home Brand carousel ${width}px`);
    assert.ok(
      homeGeometry.targets.every((target) => target.width >= 44 && target.height >= 44),
      `Home target size ${width}px`,
    );
    evidence.homeViewports.push({ width, height, ...homeGeometry });
    if ([320, 375, 430, 768, 1280, 1440, 1920].includes(width))
      await page.screenshot({ path: resolve(homeOutput, `home-${width}.png`), fullPage: true });
  }
  evidence.checks.push(
    'Homepage visual/AX matrix uses API-ordered Category and Brand anchors only; mobile uses bounded horizontal discovery carousels, desktop Category grid reflows at shared breakpoints, document overflow stays closed and 44px targets are preserved',
  );

  await gotoPage(origin + '/category/');
  assert.match(await page.locator('main').innerText(), /۲ محصول/);
  assert.match(await page.locator('.progressive-pagination__progress').innerText(), /۱ از ۲ محصول/);
  assert.equal(
    await page.locator('.progressive-pagination a[rel=next]').getAttribute('href'),
    '/category/?page=2',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/category/',
  );

  await page.locator('.progressive-pagination a[rel=next]').click();
  await page.locator('.product-card').nth(1).waitFor();
  assert.equal(new URL(page.url()).pathname, '/category/');
  assert.equal(new URL(page.url()).search, '?page=2');
  assert.equal(await page.locator('.product-card').count(), 2);
  assert.match(await page.locator('.progressive-pagination__progress').innerText(), /۲ از ۲ محصول/);
  assert.equal(await page.locator('.progressive-pagination a[rel=next]').count(), 0);
  assert.equal(
    await page.locator('.progressive-pagination a[rel=prev]').getAttribute('href'),
    '/category/',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/category/?page=2',
  );
  assert.match(await page.getByRole('status').last().innerText(), /صفحه ۲ بارگذاری شد/);

  await page.goBack();
  await page.waitForURL(origin + '/category/');
  assert.equal(await page.locator('.product-card').count(), 1);
  assert.equal(
    await page.locator('.progressive-pagination a[rel=next]').getAttribute('href'),
    '/category/?page=2',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/category/',
  );

  await page.goForward();
  await page.waitForURL(origin + '/category/?page=2');
  await page.locator('.product-card').nth(1).waitFor();
  assert.equal(await page.locator('.product-card').count(), 2);
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/category/?page=2',
  );

  await gotoPage(origin + '/category/?page=2');
  assert.match(await page.locator('.progressive-pagination__progress').innerText(), /۱ از ۲ محصول/);
  assert.equal(
    await page.locator('.progressive-pagination a[rel=prev]').getAttribute('href'),
    '/category/',
  );
  assert.equal(await page.locator('.progressive-pagination a[rel=next]').count(), 0);
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/category/?page=2',
  );

  await gotoPage(origin + '/category/?sort=priceAsc');
  assert.equal(await page.getByRole('navigation', { name: 'مرتب‌سازی محصولات' }).count(), 1);
  assert.equal(
    await page
      .getByRole('navigation', { name: 'مرتب‌سازی محصولات' })
      .locator('[aria-current=true]')
      .innerText(),
    'ارزان‌ترین',
  );
  assert.equal(
    await page.locator('.progressive-pagination a[rel=next]').getAttribute('href'),
    '/category/?sort=priceAsc&page=2',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/category/?sort=priceAsc',
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);

  await gotoPage(origin + '/category/?sort=priceDesc&page=2');
  assert.equal(
    await page.locator('.progressive-pagination a[rel=prev]').getAttribute('href'),
    '/category/?sort=priceDesc',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/category/?sort=priceDesc&page=2',
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  await expectNotFound(origin + '/category/?sort=invalid');
  await expectNotFound(origin + '/product/?sort=priceAsc');

  await gotoPage(origin + '/category/?brandId=' + facetBrandId + '&sort=priceAsc');
  await page.locator('.brand-facet').evaluate((element) => element.setAttribute('open', ''));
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
    await page.locator('.progressive-pagination a[rel=next]').getAttribute('href'),
    '/category/?brandId=' + facetBrandId + '&sort=priceAsc&page=2',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/category/?brandId=' + facetBrandId + '&sort=priceAsc',
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  await expectNotFound(origin + '/category/?brandId=invalid');
  await expectNotFound(origin + '/product/?brandId=' + facetBrandId);

  await gotoPage(
    origin +
      '/category/?minPriceToman=10000&maxPriceToman=200000&availability=inStock&sort=priceAsc',
  );
  await page.locator('.plp-filter-panel').evaluate((element) => element.setAttribute('open', ''));
  assert.equal(await page.locator('input[name=minPriceToman]').inputValue(), '10000');
  assert.equal(await page.locator('input[name=maxPriceToman]').inputValue(), '200000');
  assert.equal(await page.locator('input[name=availability]').isChecked(), true);
  assert.equal(
    await page.locator('.progressive-pagination a[rel=next]').getAttribute('href'),
    '/category/?minPriceToman=10000&maxPriceToman=200000&availability=inStock&sort=priceAsc&page=2',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin +
      '/category/?minPriceToman=10000&maxPriceToman=200000&availability=inStock&sort=priceAsc',
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  assert.ok(
    requests.some(
      (request) =>
        request.includes('/categories/category/page') &&
        request.includes('minPriceIrr=100000') &&
        request.includes('maxPriceIrr=2000000') &&
        request.includes('availability=inStock'),
    ),
  );
  await expectNotFound(origin + '/category/?availability=invalid');
  await expectNotFound(origin + '/product/?minPriceToman=10000');

  await gotoPage(origin + '/brand/');
  assert.equal(await page.getByRole('heading', { level: 1, name: 'برند آزمایشی' }).count(), 1);
  assert.match(await page.locator('main').innerText(), /۲ محصول/);
  assert.equal(await page.locator('.product-card').count(), brand.items.length);
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), origin + '/brand/');
  assert.equal(
    await page.locator('.progressive-pagination a[rel=next]').getAttribute('href'),
    '/brand/?page=2',
  );

  await gotoPage(origin + '/brand/?sort=priceAsc');
  assert.equal(
    await page
      .getByRole('navigation', { name: 'مرتب‌سازی محصولات' })
      .locator('[aria-current=true]')
      .innerText(),
    'ارزان‌ترین',
  );
  assert.equal(
    await page.locator('.progressive-pagination a[rel=next]').getAttribute('href'),
    '/brand/?sort=priceAsc&page=2',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/brand/?sort=priceAsc',
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);

  await gotoPage(origin + '/brand/?sort=priceDesc&page=2');
  assert.equal(
    await page.locator('.progressive-pagination a[rel=prev]').getAttribute('href'),
    '/brand/?sort=priceDesc',
  );
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/brand/?sort=priceDesc&page=2',
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  await expectNotFound(origin + '/brand/?sort=invalid');

  await gotoPage(origin + '/brand/?minPriceToman=10000&availability=inStock');
  await page.locator('.plp-filter-panel').evaluate((element) => element.setAttribute('open', ''));
  assert.equal(await page.locator('input[name=minPriceToman]').inputValue(), '10000');
  assert.equal(await page.locator('input[name=availability]').isChecked(), true);
  assert.equal(
    await page.locator('link[rel=canonical]').getAttribute('href'),
    origin + '/brand/?minPriceToman=10000&availability=inStock',
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);

  emptyCategory = true;
  await gotoPage(origin + '/category/');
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
  await plain.goto(origin + '/');
  const categoryHref = await plain.locator('.home__category-link').first().getAttribute('href');
  assert.equal(categoryHref, '/category/');
  await plain.goto(origin + categoryHref);
  assert.equal(new URL(plain.url()).pathname, '/category/');
  await plain.goto(origin + '/');
  const brandHref = await plain.locator('.home__brand-link').first().getAttribute('href');
  assert.equal(brandHref, '/brand/');
  await plain.goto(origin + brandHref);
  assert.equal(new URL(plain.url()).pathname, '/brand/');
  await noJs.close();

  for (const [width, height] of [
    [320, 800],
    [375, 812],
    [390, 844],
    [430, 932],
    [768, 1024],
    [1024, 900],
    [1280, 900],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await gotoPage(origin + '/category/');
    const plpGeometry = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      targets: [
        ...document.querySelectorAll(
          '.brand-facet > summary, .discovery-sort a, .discovery-sort [aria-current=true], .progressive-pagination a',
        ),
      ]
        .map((link) => {
          const rect = link.getBoundingClientRect();
          return { width: rect.width, height: rect.height, x: rect.x, right: rect.right };
        })
        .filter((target) => target.width > 0 && target.height > 0),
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
    if ([320, 375, 430, 768, 1280, 1440, 1920].includes(width))
      await page.screenshot({ path: resolve(plpOutput, `plp-${width}.png`), fullPage: true });
  }
  evidence.checks.push(
    'PLP visual/AX matrix 320/375/390/430/768/1024/1280/1440/1920: no horizontal overflow and visible filter/sort/pagination targets remain at least 44px',
  );

  for (const [width, height] of [
    [320, 800],
    [375, 812],
    [390, 844],
    [430, 932],
    [768, 1024],
    [1023, 900],
    [1024, 900],
    [1280, 900],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await gotoPage(origin + '/product/');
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
    if ([320, 375, 430, 768, 1280, 1440, 1920].includes(width))
      await page.screenshot({ path: resolve(pdpOutput, `pdp-${width}.png`), fullPage: true });
  }
  evidence.checks.push(
    'PDP visual/AX matrix 320/375/390/430/768/1023/1024/1280/1440/1920: one-to-two-column 64rem boundary, no horizontal overflow, stable square media and visible large exact price',
  );

  await page.setViewportSize({ width: 320, height: 800 });
  await gotoPage(origin + '/product/');
  await addNonceStyle(
    'html { font-size:200%; } body { line-height:1.5; } * { letter-spacing:.12em !important; word-spacing:.16em !important; }',
  );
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
    await gotoPage(origin + '/product/');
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
        links: [...document.querySelectorAll('header nav a, footer a')]
          .map(box)
          .filter((value) => value.width > 0 && value.height > 0),
        discoveryDisplay: getComputedStyle(document.querySelector('.shell-header__nav')).display,
        gutter: Number.parseFloat(
          getComputedStyle(document.querySelector('.shell-header__inner')).paddingInlineStart,
        ),
      };
    });
    assert.equal(geometry.overflow, false, String(width));
    assert.equal(geometry.discoveryDisplay, width < 1024 ? 'none' : 'block');
    assert.equal(geometry.gutter, width < 768 ? 16 : width < 1024 ? 24 : 32);
    assert.ok(
      geometry.brand.width >= 44 && geometry.brand.height >= 44,
      `Brand target ${width}px: ${JSON.stringify(geometry.brand)}`,
    );
    assert.ok(
      geometry.links.every((r) => r.width >= 44 && r.height >= 44 && r.x >= 0 && r.right <= width),
      `Shell links ${width}px: ${JSON.stringify(geometry.links)}`,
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
      await gotoPage(origin + '/product/');
      await page.screenshot({ path: resolve(output, `shell-${width}.png`), fullPage: true });
    }
  }
  evidence.checks.push(
    '13 viewports and 48/64/80rem edges: target sizes, no collisions/overflow, RTL order, footer/main geometry, keyboard skip focus and next Tab',
  );
  await page.setViewportSize({ width: 320, height: 800 });
  await gotoPage(origin + '/');
  await addNonceStyle(
    'html { font-size:200%; } body { line-height:1.5; } p { margin-block-end:2em; } * { letter-spacing:0.12em !important; word-spacing:0.16em !important; }',
  );
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  for (const selector of ['.home__category-grid', '.home__brand-grid']) {
    const mobileDiscovery = await page.locator(selector).evaluate((grid) => ({
      display: getComputedStyle(grid).display,
      clientWidth: grid.clientWidth,
      scrollWidth: grid.scrollWidth,
    }));
    assert.equal(mobileDiscovery.display, 'flex', selector);
    assert.ok(
      mobileDiscovery.clientWidth > 0 && mobileDiscovery.scrollWidth >= mobileDiscovery.clientWidth,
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
  await gotoPage(origin);
  const contrastResults = await page
    .locator(
      '.shell-brand__text strong, .shell-brand__text small, .shell-actions a, .shell-discovery-nav a, footer a, footer p',
    )
    .evaluateAll((elements) => {
      const rgba = (value) => {
        const numbers = value.match(/[\d.]+/g)?.map(Number) ?? [];
        if (value.startsWith('color(srgb')) {
          return {
            r: numbers[0] ?? 0,
            g: numbers[1] ?? 0,
            b: numbers[2] ?? 0,
            a: numbers[3] ?? 1,
          };
        }
        return {
          r: (numbers[0] ?? 0) / 255,
          g: (numbers[1] ?? 0) / 255,
          b: (numbers[2] ?? 0) / 255,
          a: numbers[3] ?? 1,
        };
      };
      const composite = (front, back) => ({
        r: front.r * front.a + back.r * (1 - front.a),
        g: front.g * front.a + back.g * (1 - front.a),
        b: front.b * front.a + back.b * (1 - front.a),
        a: front.a + back.a * (1 - front.a),
      });
      const backgroundFor = (element) => {
        const layers = [];
        let current = element;
        while (current) {
          const layer = rgba(getComputedStyle(current).backgroundColor);
          if (layer.a > 0) layers.push(layer);
          if (layer.a >= 1) break;
          current = current.parentElement;
        }
        let result = { r: 1, g: 1, b: 1, a: 1 };
        for (let index = layers.length - 1; index >= 0; index -= 1)
          result = composite(layers[index], result);
        return result;
      };
      const luminance = (color) => {
        const channels = [color.r, color.g, color.b].map((channel) =>
          channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
        );
        return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
      };
      return elements
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        })
        .map((element) => {
          const foreground = rgba(getComputedStyle(element).color);
          const background = backgroundFor(element);
          const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
          return {
            label: element.textContent?.trim().slice(0, 80) ?? '',
            selector:
              element.tagName.toLowerCase() +
              (element.className ? '.' + String(element.className).split(' ').join('.') : ''),
            ratio: (values[0] + 0.05) / (values[1] + 0.05),
          };
        });
    });
  assert.ok(
    contrastResults.every((item) => item.ratio >= 4.5),
    `Shell contrast failures: ${JSON.stringify(contrastResults.filter((item) => item.ratio < 4.5))}`,
  );
  evidence.minimumShellTextContrast = Math.min(...contrastResults.map((item) => item.ratio));
  evidence.checks.push(
    'Rendered brand, navigation, current-page and footer text contrast meets 4.5:1',
  );
  // Route/status contracts are verified through the unchanged production gateway. Next.js may
  // stream an app-router notFound response with HTTP 200, so invalid dynamic routes must also prove
  // visible not-found content plus noindex instead of relying on status alone.
  for (const route of [
    '/category/?page=3',
    '/category/?page=0',
    '/category/?q=x',
    '/category/?selectedSkuId=00000000-0000-4000-8000-000000000000',
    '/product/?page=2',
  ]) {
    const response = await fetch(origin + route, { redirect: 'manual' });
    assert.ok([200, 404].includes(response.status), route);
    const body = await response.text();
    assert.match(body, /صفحه پیدا نشد/, route);
    assert.match(body, /noindex/, route);
  }
  for (const route of ['/category/?page=2', '/search/', '/cart/', '/account/'])
    assert.equal((await fetch(origin + route, { redirect: 'manual' })).status, 200, route);

  const redirectResponse = await fetch(origin + '/old-product/', { redirect: 'manual' });
  assert.ok([200, 308].includes(redirectResponse.status), '/old-product/');
  if (redirectResponse.status === 308)
    assert.equal(redirectResponse.headers.get('location'), '/product/');
  else
    assert.match(await redirectResponse.text(), /\/product\//, '/old-product/ streamed redirect');

  const outageResponse = await fetch(origin + '/outage/', { redirect: 'manual' });
  assert.ok([200, 503].includes(outageResponse.status), '/outage/');
  if (outageResponse.status === 503) {
    assert.match(outageResponse.headers.get('cache-control'), /no-store/);
    assert.match(outageResponse.headers.get('x-robots-tag'), /noindex/);
  } else {
    assert.match(
      await outageResponse.text(),
      /noindex/,
      '/outage/ streamed error must stay noindex',
    );
  }
  emptyNavigation = true;
  assert.match(await (await fetch(origin)).text(), /صفحه اصلی هنوز منتشر نشده است/);
  emptyNavigation = false;
  homeFails = true;
  const offset = requests.length;
  assert.equal((await fetch(origin + '/product/')).status, 200);
  assert.equal(
    requests.slice(offset).some((path) => path.endsWith('/storefront/home')),
    false,
  );
  const homeOutage = await fetch(origin, { redirect: 'manual' });
  assert.ok([200, 503].includes(homeOutage.status));
  if (homeOutage.status === 200) assert.match(await homeOutage.text(), /noindex/);
  homeFails = false;
  evidence.checks.push(
    'Pagination/invalid query/alias/404/outage status; unpublished Home is distinct from 503; Home outage does not affect PDP or trigger a Home fetch',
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
