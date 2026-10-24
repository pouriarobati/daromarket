// Phase 07 Tier 2 Search browser validation against the production renderer/gateway.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';
import { category, navigation } from '../../apps/storefront/.test-build/test/shell.fixture.js';
import { root, assertRuntime, spawnCommand } from './process.mjs';
import { waitReady, closeChildren } from './applications.mjs';

assertRuntime();
const output = resolve(root, 'test-results/phase-07-search');
await mkdir(output, { recursive: true });
const requests = [];
const noResult = 'دارومارکتناموجودzzq987';
const facetBrandId = '00000000-0000-4000-8000-000000000099';
const emptyBrandId = '00000000-0000-4000-8000-000000000098';
const api = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  requests.push(url.pathname + url.search);
  let status = 200;
  let body;
  if (url.pathname.endsWith('/health/ready')) body = { status: 'ok' };
  else if (url.pathname.endsWith('/navigation')) body = navigation;
  else if (url.pathname.endsWith('/storefront/home'))
    body = { evaluatedAt: category.evaluatedAt, sections: [] };
  else if (url.pathname.endsWith('/storefront/feature-flags')) body = { flags: [] };
  else if (url.pathname.endsWith('/storefront/search/products')) {
    const q = url.searchParams.get('q') ?? '';
    const page = Number(url.searchParams.get('page') ?? 1);
    const sort = url.searchParams.get('sort') ?? '';
    const brandId = url.searchParams.get('brandId') ?? '';
    if (q === '__outage__') status = 503;
    else if (
      page > 2 ||
      (sort && !['priceAsc', 'priceDesc'].includes(sort)) ||
      (brandId && ![facetBrandId, emptyBrandId].includes(brandId))
    )
      status = 404;
    else if (!q.trim())
      body = {
        items: [],
        pageInfo: { page: 1, pageSize: 24, total: 0, pageCount: 0 },
        evaluatedAt: category.evaluatedAt,
        query: q,
        normalizedQuery: '',
        queryState: 'empty',
        facets: [],
        brandFacet: { values: [] },
        categoryFacet: { values: [] },
      };
    else if (q === noResult || brandId === emptyBrandId)
      body = {
        items: [],
        pageInfo: { page: 1, pageSize: 24, total: 0, pageCount: 0 },
        evaluatedAt: category.evaluatedAt,
        query: q,
        normalizedQuery: q,
        queryState: 'no_results',
        facets: [],
        brandFacet: {
          values: [
            { brandId: facetBrandId, name: 'برند فیلتر', count: 26 },
            ...(brandId === emptyBrandId
              ? [{ brandId: emptyBrandId, name: 'برند بدون نتیجه', count: 0 }]
              : []),
          ],
        },
        categoryFacet: { values: [] },
      };
    else
      body = {
        items: category.items,
        pageInfo: { page, pageSize: 24, total: brandId ? 20 : 26, pageCount: 2 },
        evaluatedAt: category.evaluatedAt,
        query: q,
        normalizedQuery: q.replaceAll('ي', 'ی'),
        queryState: 'results',
        facets: [],
        brandFacet: {
          values: [{ brandId: facetBrandId, name: 'برند فیلتر', count: 26 }],
        },
        categoryFacet: { values: [] },
      };
  } else status = 404;
  if (url.pathname.endsWith('/storefront/search/products') && status < 400) {
    body = {
      priceFacet: { minIrr: '10000', maxIrr: '9000000' },
      availabilityFacet: { inStockCount: body.queryState === 'results' ? 19 : 0 },
      ...body,
    };
  }
  res.writeHead(status, {
    'content-type': 'application/json',
    'cache-control': 'no-store',
    'x-request-id': 'req-search-browser',
  });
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
  browser: '',
  viewports: [],
  checks: [],
};
try {
  await waitReady(origin, [child]);
  browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
  evidence.browser = browser.version();
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const gotoPage = async (url, expectSearchContent = true) => {
    const response = await page.goto(url);
    if (response.status() < 500) await page.locator('#main-content').waitFor();
    if (expectSearchContent)
      await page.locator('.search-page, .search-page__state[role="alert"]').first().waitFor();
    return response;
  };

  let response = await gotoPage(origin + '/search');
  assert.equal(response.status(), 200);
  assert.equal(
    await page.getByRole('heading', { level: 1, name: 'دنبال چه محصولی هستید؟' }).count(),
    1,
  );
  assert.equal(
    await page
      .getByRole('heading', { level: 2, name: 'برای شروع می‌توانید این‌ها را جستجو کنید' })
      .count(),
    1,
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /follow/);
  const form = page.locator('.search-discovery__form');
  assert.equal(await form.getAttribute('method'), 'get');
  assert.equal(await form.getAttribute('action'), '/search');
  const input = form.getByLabel('جستجوی محصولات');
  assert.equal(await input.getAttribute('maxlength'), '200');

  response = await gotoPage(origin + '/search?q=' + encodeURIComponent('ويتامين'));
  assert.equal(response.status(), 200);
  assert.equal(await page.locator('.product-card').count(), category.items.length);
  assert.match(
    await page.locator('#main-content').innerText(),
    /۲۶ محصول مطابق جستجو و فیلترهای شما/,
  );
  assert.match(await page.locator('#main-content').innerText(), /تومان/);
  assert.doesNotMatch(await page.locator('#main-content').innerText(), /ریال/);
  assert.equal(await page.locator('.shell-search input[name="q"]').inputValue(), 'ويتامين');
  assert.equal(
    await page
      .getByRole('navigation', { name: 'مرتب‌سازی محصولات' })
      .locator('[aria-current=true]')
      .innerText(),
    'پیش‌فرض',
  );
  assert.match(
    await page.getByRole('link', { name: 'نمایش محصولات بیشتر' }).getAttribute('href'),
    /page=2/,
  );
  assert.equal(await page.locator('.brand-facet > summary').count(), 1);
  assert.equal((await page.locator('.brand-facet > summary').textContent())?.trim(), 'فیلتر برند');

  response = await gotoPage(
    origin +
      '/search?q=' +
      encodeURIComponent('ويتامين') +
      '&brandId=' +
      facetBrandId +
      '&sort=priceAsc',
  );
  assert.equal(response.status(), 200);
  assert.match((await page.locator('.brand-facet > summary').textContent()) ?? '', /برند فیلتر/);
  assert.match(
    (await page.locator('.brand-facet [aria-current=true]').textContent()) ?? '',
    /برند فیلتر.*۲۶/,
  );
  assert.match(await page.locator('.brand-facet__clear').getAttribute('href'), /sort=priceAsc/);
  assert.match(
    await page.getByRole('link', { name: 'نمایش محصولات بیشتر' }).getAttribute('href'),
    /brandId=.*sort=priceAsc.*page=2/,
  );
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);

  response = await gotoPage(
    origin + '/search?q=' + encodeURIComponent('ويتامين') + '&brandId=' + emptyBrandId,
  );
  assert.equal(response.status(), 200);
  assert.match(await page.locator('#main-content').innerText(), /محصولی پیدا نشد/);
  assert.match(
    await page.locator('#main-content').innerText(),
    /با فیلترهای فعلی نتیجه‌ای پیدا نشد/,
  );
  assert.match(
    (await page.locator('.brand-facet [aria-current=true]').textContent()) ?? '',
    /برند بدون نتیجه.*۰/,
  );
  assert.equal(await page.locator('.product-card').count(), 0);

  response = await gotoPage(
    origin + '/search?q=' + encodeURIComponent('ويتامين') + '&sort=priceDesc&page=2',
  );
  assert.equal(response.status(), 200);
  assert.equal(
    await page
      .getByRole('navigation', { name: 'مرتب‌سازی محصولات' })
      .locator('[aria-current=true]')
      .innerText(),
    'گران‌ترین',
  );
  assert.equal(await page.getByRole('link', { name: 'صفحه قبل' }).count(), 0);
  assert.equal(await page.getByRole('link', { name: 'صفحه بعد' }).count(), 0);
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);

  response = await gotoPage(origin + '/search?q=' + encodeURIComponent(noResult));
  assert.equal(response.status(), 200);
  assert.match(await page.locator('#main-content').innerText(), /محصولی پیدا نشد/);
  assert.equal(await page.locator('.product-card').count(), 0);

  for (const path of [
    '/search?page=0',
    '/search?q=a&q=b',
    '/search?unknown=1',
    '/search?q=vitamin&sort=invalid',
    '/search?q=vitamin&brandId=invalid',
    '/search?q=' + 'x'.repeat(201),
  ]) {
    response = await gotoPage(origin + path, false);
    assert.ok([200, 404].includes(response.status()), path);
    const robotsValues = await page
      .locator('meta[name=robots]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('content') ?? ''));
    assert.ok(
      robotsValues.some((value) => /noindex/.test(value)),
      path,
    );
    assert.match(await page.locator('#main-content').innerText(), /صفحه پیدا نشد/);
  }
  response = await gotoPage(origin + '/search?q=__outage__');
  assert.equal(response.status(), 200);
  assert.match(await page.locator('#main-content').innerText(), /دریافت نتایج جستجو انجام نشد/);
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);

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
    await gotoPage(origin + '/search?q=' + encodeURIComponent('ويتامين'));
    const geometry = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      targets: [
        ...document.querySelectorAll(
          '.shell-search button, .brand-facet > summary, .discovery-sort a, .discovery-sort [aria-current=true], .progressive-pagination a',
        ),
      ]
        .map((el) => {
          const rect = el.getBoundingClientRect();
          return { width: rect.width, height: rect.height, x: rect.x, right: rect.right };
        })
        .filter((target) => target.width > 0 && target.height > 0),
    }));
    assert.equal(geometry.overflow, false, `Search overflow ${width}px`);
    assert.ok(
      geometry.targets.every(
        (target) =>
          target.width >= 44 && target.height >= 44 && target.x >= 0 && target.right <= width,
      ),
      `Search targets ${width}px: ${JSON.stringify(geometry.targets.filter((target) => !(target.width >= 44 && target.height >= 44 && target.x >= 0 && target.right <= width)))}`,
    );
    evidence.viewports.push({ width, height, ...geometry });
    if ([320, 375, 430, 768, 1280, 1440, 1920].includes(width))
      await page.screenshot({ path: resolve(output, `search-${width}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await gotoPage(origin + '/search?q=' + encodeURIComponent('ويتامين'));
  await page.evaluate((css) => {
    const nonce = document.querySelector('[nonce]')?.nonce ?? '';
    const style = document.createElement('style');
    if (nonce) style.nonce = nonce;
    style.textContent = css;
    document.head.append(style);
  }, 'html { font-size:200%; } body { line-height:1.5; } * { letter-spacing:0.12em !important; word-spacing:0.16em !important; }');
  const zoomGeometry = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > innerWidth,
    offenders: [...document.querySelectorAll('body *')]
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName,
          className: typeof element.className === 'string' ? element.className : '',
          text: element.textContent?.trim().slice(0, 60) ?? '',
          left: rect.left,
          right: rect.right,
          width: rect.width,
        };
      })
      .filter((item) => item.left < -0.5 || item.right > innerWidth + 0.5)
      .slice(0, 20),
  }));
  assert.equal(
    zoomGeometry.overflow,
    false,
    `200% Search reflow offenders: ${JSON.stringify(zoomGeometry.offenders)}`,
  );
  await page.screenshot({ path: resolve(output, 'search-320-text-200.png'), fullPage: true });
  assert.deepEqual(errors, []);
  evidence.checks.push(
    'CSR Search states, noindex/follow, GET form, query preservation, pagination and Toman ProductCard PASS',
  );
  evidence.checks.push(
    'Invalid/array/oversized query renders the noindex Not Found state (Next may stream it with HTTP 200); CSR API outage in-page error and noindex PASS',
  );
  evidence.checks.push(
    'Search visual/AX matrix 320/375/390/430/768/1024/1280/1440/1920 has no overflow and preserves 44px targets; 320px/200% text reflow PASS',
  );
  await writeFile(resolve(output, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log(
    `PASS: Search browser checks, ${evidence.viewports.length} viewports; ${evidence.channel} ${evidence.browser}`,
  );
  console.log('Evidence: test-results/phase-07-search');
  await context.close();
} catch (error) {
  console.error(logs);
  throw error;
} finally {
  await browser?.close();
  await closeChildren([child]);
  await new Promise((done) => api.close(done));
}
