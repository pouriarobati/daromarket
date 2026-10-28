// Built Storefront, loopback-only synthetic DTO transport; no database or providers.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, expect } from '@playwright/test';
import {
  navigation,
  category,
  product,
} from '../../apps/storefront/.test-build/test/shell.fixture.js';
import { root, assertRuntime, spawnCommand } from './process.mjs';
import { waitReady, closeChildren } from './applications.mjs';

assertRuntime();
const id = '00000000-0000-4000-8000-000000000301';
const at = '2026-10-22T00:00:00Z';
const orderPosts = [];
const paymentPosts = [];
let committedOrder = null;
let paymentRecovery = {
  paymentStatus: 'unpaid',
  orderStatus: 'pending',
  attemptState: null,
  provider: null,
  redirectUrl: null,
};
let recoveryTest = false;
const account = {
  customerId: id,
  displayName: 'مشتری آزمون',
  phone: '09121234567',
  email: 'fixture@example.test',
  marketingConsent: false,
};
let address = {
  id,
  version: '1',
  label: 'خانه آزمون',
  recipientName: 'گیرنده آزمون',
  recipientPhone: account.phone,
  provinceId: '123',
  cityId: '1230001001576',
  province: 'تهران',
  city: 'تهران',
  addressLine1: 'نشانی ساختگی آزمون',
  addressLine2: null,
  postalCode: '1234567890',
  latitude: 35.7,
  longitude: 51.4,
  isDefault: true,
};
const cart = {
  id,
  version: '1',
  state: 'active',
  items: [
    {
      id,
      productId: id,
      skuId: id,
      title: 'محصول آزمون',
      skuCode: 'TEST',
      quantity: 1,
      unitSellingIrr: '1000000',
      lineSubtotalIrr: '1000000',
      availableQuantity: '10',
      issue: null,
    },
  ],
  subtotalIrr: '1000000',
  minimumOrderSubtotalIrr: '0',
  quoteFingerprint: 'fixture',
  issues: [],
  evaluatedAt: at,
};
const attempt = {
  id,
  version: '1',
  state: 'open',
  cartId: id,
  cartVersion: '1',
  guestName: address.recipientName,
  phone: account.phone,
  email: account.email,
  address,
  quote: {
    id,
    status: 'delivery_unresolved',
    subtotalIrr: cart.subtotalIrr,
    discountIrr: '0',
    shippingIrr: null,
    taxIrr: null,
    totalIrr: null,
    quoteFingerprint: 'fixture',
    evaluatedAt: at,
    expiresAt: '2099-01-01T00:00:00Z',
    lines: cart.items,
  },
};
const starts = [];
const updates = [];
const profileUpdates = [];
const collectionPath = '/collection/' + id + '/';
const homeProducts = Array.from({ length: 6 }, (_, index) => ({
  ...category.items[0],
  id: id.slice(0, -1) + index,
}));
const collectionProducts = Array.from({ length: 72 }, (_, index) => ({
  ...homeProducts[index % homeProducts.length],
  id: '00000000-0000-4000-8000-' + String(1000 + index).padStart(12, '0'),
}));
const bannerArtwork =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="320"><rect width="960" height="320" fill="#ddeeea"/></svg>',
  );
const homeBanners = Array.from({ length: 2 }, (_, index) => ({
  id: `ui-banner-${index}`,
  title: `بنر آزمون ${index + 1}`,
  ratio: '3:1',
  targetPath: null,
  media: {
    assetId: `ui-banner-media-${index}`,
    manifestVersion: '1',
    alt: `بنر آزمون ${index + 1}`,
    derivatives: [
      {
        profile: 'home-wide-960',
        width: 960,
        height: 320,
        mimeType: 'image/svg+xml',
        url: bannerArtwork,
      },
    ],
  },
}));
const homeLandings = Array.from({ length: 8 }, (_, index) => ({
  id: `ui-landing-${index}`,
  title: `لندینگ ${index + 1}`,
  subtitle: null,
  targetPath: collectionPath,
  media:
    index === 0
      ? {
          assetId: 'ui-landing-media-0',
          manifestVersion: '1',
          alt: 'تصویر لندینگ آزمون',
          derivatives: [
            {
              profile: 'square-320',
              width: 320,
              height: 320,
              mimeType: 'image/webp',
              url: 'http://127.0.0.1/brand/approved-square.webp',
            },
          ],
        }
      : null,
  background: {
    backgroundType: 'none',
    backgroundColor: null,
    gradientFrom: null,
    gradientTo: null,
    gradientAngle: 135,
  },
}));
const api = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const path = url.pathname.replace(/\/$/, '');
  const send = (body, status = 200) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  if (path.endsWith('/health/ready')) return send({ status: 'ok' });
  if (path.endsWith('/storefront/route')) {
    const target = url.searchParams.get('path');
    const kind = target === '/product/' ? 'product' : target === '/category/' ? 'category' : null;
    return kind ? send({ kind, resourceId: kind }) : send({ code: 'ResourceNotFound' }, 404);
  }
  if (path.endsWith('/products/product')) return send(product);
  if (path.endsWith('/categories/category/page')) return send(category);
  if (path.endsWith('/navigation')) return send(navigation);
  if (path.endsWith('/storefront/home'))
    return send({
      sections: [
        {
          sectionType: 'product_collection',
          title: 'تخفیفات طلایی',
          collectionPath,
          collectionVisual: null,
          products: homeProducts,
          banners: [],
          landings: [],
          brands: [],
          categories: [],
          articles: [],
        },
        {
          sectionType: 'mega_banner',
          title: 'اسلایدر بنر آزمون',
          products: [],
          banners: homeBanners,
          landings: [],
          brands: [],
          categories: [],
          articles: [],
        },
        {
          sectionType: 'landing_row',
          title: 'لندینگ‌های آزمون',
          displayStyle: 'circle_rail',
          products: [],
          banners: [],
          landings: homeLandings,
          brands: [],
          categories: [],
          articles: [],
        },
      ],
      evaluatedAt: at,
    });
  if (path.endsWith('/product-collections/' + id + '/page'))
    return send({
      id,
      title: 'تخفیفات طلایی',
      items: collectionProducts.slice(
        (Number(url.searchParams.get('page') ?? 1) - 1) * 24,
        Number(url.searchParams.get('page') ?? 1) * 24,
      ),
      pageInfo: {
        page: Number(url.searchParams.get('page') ?? 1),
        hasNextPage: Number(url.searchParams.get('page') ?? 1) < 3,
      },
      evaluatedAt: at,
    });
  if (path.endsWith('/account/profile') && req.method === 'PATCH') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    profileUpdates.push(body);
    Object.assign(account, body);
    return send(account);
  }
  if (path.endsWith('/catalog/categories'))
    return send({
      items: [
        { id, name: 'مکمل بدنسازی', parentId: null, path: '/category/' },
        { id: id.slice(0, -1) + '2', name: 'پروتئین', parentId: id, path: '/category/protein/' },
        {
          id: id.slice(0, -1) + '3',
          name: 'پروتئین وی (Whey Protein)',
          parentId: id.slice(0, -1) + '2',
          path: '/category/whey/',
        },
        {
          id: id.slice(0, -1) + '4',
          name: 'مراقبت از مو',
          parentId: null,
          path: '/category/hair/',
        },
        ...Array.from({ length: 7 }, (_, index) => ({
          id: '00000000-0000-4000-8000-' + String(400 + index).padStart(12, '0'),
          name: 'دسته آزمون ' + (index + 1),
          parentId: null,
          path: '/category/fixture-' + index + '/',
        })),
      ],
    });
  if (path.endsWith('/storefront/cart')) return send(cart);
  if (path.endsWith('/account/session')) return send(account);
  if (path.endsWith('/storefront/customer-reviews')) return send({ reviews: [], awaiting: [] });
  if (path.endsWith('/account/addresses')) return send({ items: [address] });
  if (path.endsWith('/account/addresses/' + id) && req.method === 'PUT') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    updates.push({ body, version: req.headers['if-match'] });
    address = { ...address, ...body, version: '2' };
    return send(address);
  }
  if (/\/account\/(orders|sessions)$/.test(path)) return send({ items: [] });
  if (path.endsWith('/wishlist')) return send({ version: '1', items: [], evaluatedAt: at });
  if (path.endsWith('/geo/provinces')) return send({ items: [{ id: '123', name: 'تهران' }] });
  if (path.endsWith('/geo/provinces/123/cities'))
    return send({
      items: [{ id: address.cityId, provinceId: '123', name: 'تهران', countyName: 'تهران' }],
    });
  if (path.endsWith('/storefront/checkout') && req.method === 'POST') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    starts.push({ key: req.headers['idempotency-key'], match: req.headers['if-match'], body: raw });
    return starts.length === 1 ? send({ code: 'ServiceUnavailable' }, 503) : send(attempt, 201);
  }
  if (path.endsWith('/checkout/' + id + '/refresh') && req.method === 'POST') {
    attempt.version = String(Number(attempt.version) + 1);
    attempt.quote.status = 'delivery_unresolved';
    attempt.quote.quoteFingerprint = cart.quoteFingerprint;
    attempt.quote.expiresAt = new Date(Date.now() + 600_000).toISOString();
    return send(attempt);
  }
  if (path.endsWith('/checkout/' + id + '/order') && req.method === 'POST') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    orderPosts.push({
      key: req.headers['idempotency-key'],
      match: req.headers['if-match'],
      body: raw,
    });
    if (orderPosts.length === 1) return send({ code: 'ServiceUnavailable' }, 503);
    committedOrder = {
      id,
      orderId: id,
      orderNumber: 'DM-RECOVERY-TEST',
      status: 'pending',
      orderStatus: 'pending',
      paymentStatus: 'unpaid',
      totalIrr: cart.subtotalIrr,
      lines: cart.items,
    };
    return send(committedOrder, 201);
  }
  if (path.endsWith('/checkout/' + id + '/result'))
    return committedOrder ? send(committedOrder) : send({ code: 'ResourceNotFound' }, 404);
  if (path.endsWith('/checkout/' + id + '/payment-result')) return send(paymentRecovery);
  if (path.endsWith('/payments/zibal/' + id + '/start')) {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    paymentPosts.push({ key: req.headers['idempotency-key'], body: raw });
    paymentRecovery = {
      ...paymentRecovery,
      attemptState: 'redirect_pending',
      provider: 'zibal',
    };
    return send({ code: 'ServiceUnavailable' }, 503);
  }
  if (path.endsWith('/checkout/' + id))
    return committedOrder ? send({ code: 'ResourceNotFound' }, 404) : send(attempt);
  if (path.endsWith('/shipping-options'))
    return send({
      items: recoveryTest
        ? [
            {
              rateId: id,
              code: 'fixture-shipping',
              name: 'ارسال تست',
              amountIrr: '0',
              icon: null,
            },
          ]
        : [],
    });
  if (path.endsWith('/shipping-selection') && req.method === 'POST') {
    attempt.version = String(Number(attempt.version) + 1);
    attempt.quote.status = 'ready';
    return send({ attemptVersion: attempt.version, totalIrr: cart.subtotalIrr });
  }
  if (path.endsWith('/payment-methods'))
    return send({ methods: recoveryTest ? [{ code: 'zibal' }] : [], localSimulatorEnabled: false });
  return send({ code: 'ResourceNotFound' }, 404);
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
// Resolve the image fixture against this ephemeral storefront so that the
// production URL/format guards exercise a real, decodable same-origin asset.
homeLandings[0].media.derivatives[0].url = origin + '/brand/approved-square.webp';
const child = spawnCommand(process.execPath, ['scripts/foundation/serve-storefront.mjs'], {
  env: {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([key]) => !/^(DARO_|VITE_|NEXT_PUBLIC_)/.test(key)),
    ),
    NODE_ENV: 'production',
    DARO_ENV: 'test',
    PORT: String(port),
    HOSTNAME: '127.0.0.1',
    DARO_STOREFRONT_INTERNAL_PORT: String(internalPort),
    DARO_PUBLIC_ORIGIN: origin,
    DARO_API_ORIGIN: `http://127.0.0.1:${api.address().port}`,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '';
for (const stream of [child.stdout, child.stderr])
  stream.on('data', (chunk) => {
    logs = (logs + chunk).slice(-6000);
  });
let browser;
const output = resolve(root, 'test-results/ui-ux-audit');
const checks = [];
try {
  await waitReady(origin, [child]);
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  await mkdir(output, { recursive: true });
  for (const width of [767, 768, 1023, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(origin + '/product/');
    await expect(page.locator('.shell-discovery-nav')).toBeVisible();
    for (const link of await page.locator('.shell-footer__group a').all())
      await expect(link).toBeVisible();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    await page.screenshot({ path: resolve(output, 'shell-' + width + '.png'), fullPage: true });
  }
  checks.push('Tablet navigation and desktop footer at 767/768/1023/1024/1440px');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(origin + '/category/');
  await page.locator('.product-card__quick-view-link').first().click();
  await expect(page.locator('dialog.product-quick-view')).toBeVisible();
  await page.locator('.product-quick-view__scroll').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  const close = await page.locator('.product-quick-view__close').boundingBox();
  const scroller = await page.locator('.product-quick-view__scroll').boundingBox();
  assert.ok(
    close.y + close.height <= scroller.y + 1,
    'Quick PDP controls stay over the fixed image, clear of the scrolling text',
  );
  await page.screenshot({ path: resolve(output, 'qpdp-320-scrolled.png'), fullPage: true });
  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press('Tab');
    assert.ok(
      await page.evaluate(
        () =>
          Boolean(document.activeElement?.closest('dialog')) ||
          document.activeElement === document.body,
      ),
      'Native dialog permits browser chrome but never focuses an underlying page control',
    );
  }
  await page.locator('.product-quick-view__close').click();
  await expect(page.locator('.product-card__quick-view-link').first()).toBeFocused();
  await page.locator('.product-card__quick-view-link').first().click();
  await expect(page.locator('dialog.product-quick-view')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.product-quick-view')).toHaveCount(0);
  await expect(page.locator('.product-card__quick-view-link').first()).toBeFocused();
  const mobileFilter = page.locator('.plp-filter-panel--mobile');
  await expect(page.locator('.plp-filter-panel--desktop')).toBeHidden();
  await expect(mobileFilter).toBeVisible();
  await mobileFilter.locator(':scope > summary').click();
  await expect(mobileFilter).toHaveAttribute('aria-modal', 'true');
  await expect(mobileFilter.locator('.mobile-sheet__close')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(mobileFilter.locator(':scope > summary')).toBeFocused();
  await expect(mobileFilter).not.toHaveAttribute('open', '');
  checks.push('320px Quick PDP image control separation and filter Escape/focus restoration');
  await page.goto(origin + '/categories/');
  const navLinks = page.locator('.shell-mobile-nav > a');
  assert.deepEqual(
    await navLinks.evaluateAll((links) => links.map((link) => link.getAttribute('href'))),
    ['/', '/categories', '/cart', '/blog', '/account'],
  );
  const positions = await navLinks.evaluateAll((links) =>
    links.map((link) => link.getBoundingClientRect().x),
  );
  assert.ok(
    positions.every((x, index) => index === 0 || x < positions[index - 1]),
    'approved order is visual RTL',
  );
  const proteinDisclosure = page.locator('.category-browser__children summary').first();
  const wheyLink = page.getByRole('link', { name: 'پروتئین وی (Whey Protein)', exact: true });
  await expect(wheyLink).toBeVisible();
  await proteinDisclosure.click();
  await expect(wheyLink).toBeHidden();
  await proteinDisclosure.click();
  await expect(wheyLink).toBeVisible();
  await page.getByRole('button', { name: 'مراقبت از مو', exact: true }).click();
  await expect(
    page.locator('.category-browser__panel--leaf .category-browser__leaf-card'),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'محصولات مراقبت از مو', exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: resolve(output, 'categories-two-column-320.png'), fullPage: true });
  checks.push('RTL navigation order and two-column category selection/child disclosure');
  // Compact roots must remain readable, advertise overflow and clear both docks.
  for (const [width, height] of [
    [320, 568],
    [393, 852],
    [430, 932],
    [639, 700],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin + '/categories/');
    const wheyTile = page.getByRole('link', { name: 'پروتئین وی (Whey Protein)', exact: true });
    await expect(wheyTile.locator('.category-browser__image-caption')).toHaveCount(0);
    await expect(wheyTile.locator('.category-browser__tile-label')).toContainText('پروتئین وی');
    await expect(wheyTile.locator('.category-browser__translation')).toHaveCSS('direction', 'ltr');
    const labelFits = await wheyTile
      .locator('.category-browser__tile-label')
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    assert.ok(labelFits, 'bilingual title stays inside its tile');
    if (width < 480) {
      const columns = await wheyTile.evaluate(
        (el) => getComputedStyle(el.parentElement).gridTemplateColumns.split(' ').length,
      );
      assert.equal(columns, 2, 'small mobile subcategories use two readable columns');
    }
    const more = page.getByRole('button', { name: 'ادامه دسته‌ها', exact: true });
    await expect(more).toHaveCount(0);
    const rail = page.locator('.category-browser__rail');
    let overflowState;
    try {
      await expect
        .poll(async () => {
          overflowState = await page.locator('.category-browser__roots').evaluate((el) => ({
            scrollHeight: el.scrollHeight,
            clientHeight: el.clientHeight,
            scrollTop: el.scrollTop,
            computedOverflow: getComputedStyle(el).overflowY,
          }));
          overflowState.more = await rail.getAttribute('data-more');
          return (
            overflowState.more ===
            String(
              overflowState.scrollHeight - overflowState.clientHeight - overflowState.scrollTop > 2,
            )
          );
        })
        .toBe(true);
    } catch (error) {
      throw new Error(
        `Category overflow signal mismatch at ${width}px: ${JSON.stringify(overflowState)}`,
        {
          cause: error,
        },
      );
    }
    const rootSizes = await page
      .locator('.category-browser__roots button')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
    assert.ok(
      rootSizes.every((height) => height >= 72 && height <= 89),
      'compact roots retain readable touch targets',
    );
    if (width === 320) await expect(rail).toHaveAttribute('data-more', 'true');
    await expect
      .poll(() =>
        page.evaluate(() => {
          const browser = document.querySelector('.category-browser').getBoundingClientRect();
          const dock = document.querySelector('.shell-mobile-basket').getBoundingClientRect();
          return dock.top - browser.bottom;
        }),
      )
      .toBeGreaterThanOrEqual(7);
    await page.locator('.category-browser__roots').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect(rail).toHaveAttribute('data-more', 'false');
    const last = page.getByRole('button', { name: 'دسته آزمون 7', exact: true });
    const box = await last.boundingBox();
    const dock = await page.locator('.shell-mobile-basket').boundingBox();
    assert.ok(box && dock && box.y + box.height <= dock.y, 'final root clears basket');
    await last.click();
    await expect(page.getByRole('heading', { name: 'محصولات دسته آزمون 7' })).toBeVisible();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
  }
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto(origin + '/categories/');
  await expect(page.locator('.shell-mobile-basket')).toBeVisible();
  await expect
    .poll(async () => {
      const pane = await page.locator('.category-browser').boundingBox();
      const basket = await page.locator('.shell-mobile-basket').boundingBox();
      return basket.y - (pane.y + pane.height);
    })
    .toBeGreaterThanOrEqual(7);
  const beforeDockRemoval = await page.locator('.category-browser').boundingBox();
  // Simulate the basket unmounting after the shared cart becomes empty.
  await page.locator('.shell-mobile-basket').evaluate((el) => el.remove());
  await expect
    .poll(async () => (await page.locator('.category-browser').boundingBox()).height)
    .toBeGreaterThan(beforeDockRemoval.height);
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(page.getByRole('button', { name: 'ادامه دسته‌ها', exact: true })).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 740 });
  checks.push(
    'Compact category rail fade and final-root reachability at four mobile sizes, basket removal and tablet',
  );
  await page.goto(origin + '/checkout/');
  await expect(page.locator('input[name="guestName"]')).toBeVisible();
  const submit = page.locator('.checkout-form button[type="submit"]');
  await submit.click();
  await expect(page.locator('input[name="guestName"]')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('[data-field-error]').first()).toContainText('لطفاً');
  await expect
    .poll(
      async () => {
        const field = await page.locator('input[name="guestName"]').boundingBox();
        const header = await page.locator('.shell-header').boundingBox();
        return field.y >= header.y + header.height;
      },
      { message: 'Focused field clears the sticky header after scrolling settles' },
    )
    .toBe(true);
  await page.getByLabel('اطلاعات ذخیره‌شده').selectOption(id);
  await expect(page.locator('input[name="guestName"]')).toHaveValue(address.recipientName);
  await expect(page.locator('select[name="cityId"]')).toHaveValue(address.cityId);
  await expect(page.locator('textarea[name="addressLine1"]')).toHaveValue(address.addressLine1);
  await page.screenshot({ path: resolve(output, 'saved-address-320.png'), fullPage: true });
  await submit.click();
  await expect.poll(() => starts.length).toBe(1);
  await expect(submit).toBeEnabled();
  await submit.click();
  await page.waitForURL('**/checkout/' + id + '/');
  assert.equal(starts.length, 2);
  assert.deepEqual(starts[0], starts[1]);
  assert.equal(JSON.parse(starts[0].body).latitude, null);
  assert.equal(JSON.parse(starts[0].body).longitude, null);
  await page.goto(origin + '/checkout/');
  await page.getByLabel('اطلاعات ذخیره‌شده').selectOption(id);
  await expect(page.locator('select[name="cityId"]')).toHaveValue(address.cityId);
  cart.version = '2';
  await submit.click();
  await expect(page.locator('.checkout-form').getByRole('alert')).toContainText(
    'سبد خرید در این فاصله تغییر کرده',
  );
  assert.equal(starts.length, 2, 'changed cart never posts a stale checkout');
  await expect(page.locator('textarea[name="addressLine1"]')).toHaveValue(address.addressLine1);
  await expect(page.getByText('موقعیت مکانی تحویل', { exact: true })).toHaveCount(0);
  await submit.click();
  await page.waitForURL('**/checkout/' + id + '/');
  assert.equal(starts.length, 3);
  assert.equal(starts[2].match, '"v2"');
  cart.version = '1';
  checks.push(
    'Localized visible checkout validation, canonical saved address and stable retry idempotency',
  );
  recoveryTest = true;
  Object.assign(attempt.quote, {
    status: 'ready',
    shippingMethodCode: 'fixture-shipping',
    shippingIrr: '0',
    taxIrr: '0',
    totalIrr: cart.subtotalIrr,
  });
  await page.goto(origin + '/checkout/' + id + '/');
  cart.quoteFingerprint = 'updated-price';
  await page.getByRole('button', { name: 'ثبت سفارش', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'قیمت کالاها و هزینه ارسال به‌روز شد' }),
  ).toBeVisible();
  assert.equal(orderPosts.length, 0, 'changed cart is shown before any order POST');
  await expect(page.getByRole('button', { name: 'ثبت سفارش', exact: true })).toBeEnabled();
  cart.quoteFingerprint = 'fixture';
  attempt.quote.quoteFingerprint = 'fixture';
  attempt.quote.expiresAt = new Date(Date.now() - 1000).toISOString();
  await page.reload();
  await expect(
    page.getByRole('status').filter({ hasText: 'قیمت کالاها و هزینه ارسال به‌روز شد' }),
  ).toBeVisible();
  assert.equal(orderPosts.length, 0, 'Expiry refresh never creates an order');
  await page.getByRole('button', { name: 'ثبت سفارش', exact: true }).click();
  await expect(page.getByRole('button', { name: 'بررسی نتیجه سفارش', exact: true })).toBeVisible();
  await expect.poll(() => orderPosts.length).toBe(1);
  await page.reload();
  await expect(page.getByRole('button', { name: 'ثبت سفارش', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'بررسی نتیجه سفارش', exact: true }).click();
  await expect(page.getByRole('button', { name: 'ثبت سفارش', exact: true })).toBeVisible();
  assert.equal(orderPosts.length, 1, 'recovery and reload do not repeat mutations');
  await page.getByRole('button', { name: 'ثبت سفارش', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'سفارش ثبت شد', exact: true })).toBeVisible();
  assert.equal(orderPosts.length, 2);
  assert.deepEqual(
    orderPosts[0],
    orderPosts[1],
    'explicit retry preserves exact key, version and body',
  );
  await page.getByRole('button', { name: 'پرداخت آنلاین با زیبال', exact: true }).click();

  await expect(
    page.getByRole('button', { name: 'پرداخت آنلاین با زیبال', exact: true }),
  ).toBeDisabled();
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'پرداخت آنلاین با زیبال', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'به‌روزرسانی وضعیت سفارش' }).click();
  assert.equal(paymentPosts.length, 1, 'uncertain payment is reconciled by GET, never replayed');
  paymentRecovery.redirectUrl = 'https://gateway.zibal.ir/start/123456';
  await page.getByRole('button', { name: 'به‌روزرسانی وضعیت سفارش' }).click();
  await expect(page.getByRole('link', { name: 'ادامه همان پرداخت' })).toHaveAttribute(
    'href',
    paymentRecovery.redirectUrl,
  );
  paymentRecovery = {
    ...paymentRecovery,
    attemptState: 'failed',
    redirectUrl: null,
    paymentStatus: 'failed',
  };
  await page.getByRole('button', { name: 'به‌روزرسانی وضعیت سفارش' }).click();
  await expect(
    page.getByRole('button', { name: 'پرداخت آنلاین با زیبال', exact: true }),
  ).toBeEnabled();
  await page.getByRole('button', { name: 'پرداخت آنلاین با زیبال', exact: true }).click();
  await expect.poll(() => paymentPosts.length).toBe(2);
  assert.notEqual(
    paymentPosts[0].key,
    paymentPosts[1].key,
    'terminal failed payment permits a genuinely new attempt',
  );
  checks.push(
    'Changed prices, uncertain order/payment response, refresh, read-only recovery and exact explicit retry identity',
  );
  await page.goto(origin + '/account/');
  await page.getByRole('button', { name: 'ویرایش آدرس', exact: true }).click();
  await expect(page.locator('select[name="cityId"]')).toHaveValue(address.cityId);
  await page.locator('input[name="label"]').fill('خانه ویرایش‌شده آزمون');
  await page.getByRole('button', { name: 'ذخیره آدرس', exact: true }).click();
  await expect.poll(() => updates.length).toBe(1);
  await expect(page.getByRole('region', { name: 'آدرس‌های من' }).getByRole('status')).toHaveText(
    'آدرس با موفقیت ذخیره شد.',
  );
  assert.equal(updates[0].version, '"v1"');
  assert.equal(updates[0].body.latitude, 35.7);
  assert.equal(updates[0].body.longitude, 51.4);
  checks.push(
    'Versioned saved-address edit preserves unchanged coordinates and shows local success',
  );
  // New owner decisions: compact rails, timer/focus, consent, and cart reflow.
  const consent = page.locator('input[name="marketingConsent"]');
  await expect(consent).not.toBeChecked();
  await page.getByRole('button', { name: 'ذخیره تغییرات', exact: true }).click();
  await expect.poll(() => profileUpdates.length).toBe(1);
  assert.equal(profileUpdates[0].marketingConsent, false);
  await consent.check();
  await page.getByRole('button', { name: 'ذخیره تغییرات', exact: true }).click();
  await expect.poll(() => profileUpdates.length).toBe(2);
  assert.equal(profileUpdates[1].marketingConsent, true);
  await page.reload();
  await expect(consent).toBeChecked();
  await page.locator('.account-section-selector select').selectOption('#reviews');
  await expect(page).toHaveURL(/#reviews$/);
  await expect(page.locator('#reviews')).toContainText('هنوز نظری ثبت نکرده‌اید');
  await page.locator('.account-section-selector select').selectOption('#security');
  await expect(page).toHaveURL(/#security$/);
  await page.locator('.account-section-selector select').selectOption('#profile');
  await page.goBack();
  await expect(page.locator('.account-section-selector select')).toHaveValue('#security');
  checks.push(
    'Optional consent false/true preserved on save/reload; mobile selector hash/back navigation',
  );
  cart.items[0].title = 'عنوان طولانی محصول برای آزمون شکست سطر و جلوگیری از تداخل قیمت و تعداد';
  cart.items[0].quantity = 123;
  cart.items[0].lineSubtotalIrr = '987654321000';
  cart.subtotalIrr = '987654321000';
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1440, 1000],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin + '/cart');
    await expect(page.locator('.cart-line')).toBeVisible();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    if (width <= 768) {
      const price = await page.locator('.cart-line__actions > strong').boundingBox();
      const quantity = await page.locator('.cart-quantity').boundingBox();
      assert.ok(price.y + price.height <= quantity.y, 'price has a separate row');
    }
    await page.screenshot({ path: resolve(output, `cart-long-${width}.png`), fullPage: true });
    await page
      .locator('.cart-line')
      .evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page
      .locator('.cart-line')
      .screenshot({ path: resolve(output, `cart-long-line-${width}.png`) });
    await page.goto(origin + '/account');
    await expect(page.locator('#profile')).toBeVisible();
    await page.screenshot({ path: resolve(output, `account-${width}.png`), fullPage: true });
    await page.goto(origin + '/');
    await expect(page.locator('.home-products')).toBeVisible();
    const shelf = page.locator('.home-products');
    assert.equal(await shelf.locator('.home-section__all').getAttribute('href'), collectionPath);
    assert.equal(await shelf.locator('.home-products__end a').getAttribute('href'), collectionPath);
    if (width < 640) {
      const rail = await shelf.locator('.home-products__grid').boundingBox();
      const firstTile = await shelf.locator('li:has(> .product-card)').first().boundingBox();
      const secondTile = await shelf.locator('li:has(> .product-card)').nth(1).boundingBox();
      const thirdTile = await shelf.locator('li:has(> .product-card)').nth(2).boundingBox();
      assert.ok(
        firstTile.x >= -1 && firstTile.x + firstTile.width <= width + 1,
        'first product is complete inside the mobile viewport',
      );
      assert.ok(
        secondTile.x >= -1 && secondTile.x + secondTile.width <= width + 1,
        'two PLP-width products fit inside the mobile viewport',
      );
      assert.ok(
        thirdTile.x < 0 && thirdTile.x + thirdTile.width > 8,
        'partial third product signals free horizontal scrolling without widening PLP-sized cards',
      );
      assert.ok(rail.width <= width);
      const railElement = shelf.locator('.home-products__grid');
      const initialGutter = await railElement.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          padding: parseFloat(style.paddingInlineStart),
          snap: style.scrollSnapType,
        };
      });
      assert.ok(initialGutter.padding >= 12, 'first product has a real leading gutter');
      assert.equal(initialGutter.snap, 'none', 'product rail is freely scrollable');
      assert.ok(
        firstTile.x + firstTile.width <= width - initialGutter.padding + 1,
        'the initial right gutter is visible before scrolling',
      );
      await railElement.evaluate((element) => {
        element.scrollLeft = -80;
      });
      const shiftedTile = await shelf.locator('li:has(> .product-card)').first().boundingBox();
      assert.ok(
        shiftedTile.x > firstTile.x + 40,
        'after scrolling, the initial gutter moves away with the cards',
      );
      await railElement.evaluate((element) => {
        element.scrollLeft = 0;
      });
      const hero = page.locator('.home-hero-carousel__viewport');
      assert.equal(
        await hero.evaluate((element) => getComputedStyle(element).scrollSnapType),
        'x mandatory',
        'only the multi-slide hero must snap between banners',
      );
      await hero.dispatchEvent('wheel', { deltaX: 0, deltaY: 120 });
      await expect(hero).toHaveAttribute('aria-live', 'off');
      await hero.dispatchEvent('wheel', { deltaX: 120, deltaY: 0 });
      await expect(hero).toHaveAttribute('aria-live', 'polite');
      await page.locator('.home-hero-carousel__dot').nth(1).click();
      await expect
        .poll(async () =>
          hero.evaluate((element) => {
            const viewport = element.getBoundingClientRect();
            const slide = element.children[1].getBoundingClientRect();
            return Math.abs(slide.left + slide.width / 2 - (viewport.left + viewport.width / 2));
          }),
        )
        .toBeLessThan(3);
      await hero.evaluate((element) => {
        element.scrollTo({ left: -element.clientWidth * 0.35, behavior: 'instant' });
      });
      await expect
        .poll(() =>
          hero.evaluate((element) => {
            const viewport = element.getBoundingClientRect();
            const center = viewport.left + viewport.width / 2;
            return Math.min(
              ...Array.from(element.children, (slide) => {
                const frame = slide.getBoundingClientRect();
                return Math.abs(frame.left + frame.width / 2 - center);
              }),
            );
          }),
        )
        .toBeLessThan(3);
      const landingRail = page.locator('.home-landings--circle_rail .home-landing-grid').first();
      assert.equal(
        await landingRail.evaluate((element) => getComputedStyle(element).scrollSnapType),
        'none',
      );
      const landingImage = landingRail.locator('li').first().locator('img');
      await expect(landingImage).toBeVisible();
      assert.equal(
        await landingImage.evaluate((element) => getComputedStyle(element).objectFit),
        'contain',
        'landing artwork is contained rather than cropped',
      );
      const landingPicture = await landingRail
        .locator('li')
        .first()
        .locator('picture')
        .boundingBox();
      const landingImageBounds = await landingImage.boundingBox();
      assert.ok(
        landingImageBounds.x >= landingPicture.x - 1 &&
          landingImageBounds.x + landingImageBounds.width <=
            landingPicture.x + landingPicture.width + 1,
        'landing image fits completely within the circular frame',
      );
      const landingBefore = await landingRail.locator('li').first().boundingBox();
      assert.ok(
        landingBefore.x + landingBefore.width <= width - 12,
        'circular landing has an initial leading gutter',
      );
      await landingRail.evaluate((element) => {
        element.scrollTo({ left: -75, behavior: 'instant' });
      });
      const landingAfter = await landingRail.locator('li').first().boundingBox();
      assert.ok(
        landingAfter.x > landingBefore.x + 40,
        'landing gutter moves away with content instead of clipping every card',
      );
      const basket = await page.locator('.shell-mobile-basket').boundingBox();
      const nav = await page.locator('.shell-mobile-nav').boundingBox();
      assert.ok(basket.y + basket.height <= nav.y + 1);
    }
    await page.screenshot({ path: resolve(output, `home-${width}.png`), fullPage: true });
    await shelf.locator('.home-section__all').click();
    await expect(page.locator('.collection-page h1')).toHaveText('تخفیفات طلایی');
    assert.ok(
      await page
        .locator('.collection-page h1')
        .evaluate((element) => parseFloat(getComputedStyle(element).fontSize) <= 24),
      'collection title stays compact',
    );
    await expect(page.locator('.collection-page .plp__count')).toHaveCount(0);
    // Desktop now shares the approved automatic pagination behavior with mobile.
    await page.locator('.progressive-pagination__sentinel').scrollIntoViewIfNeeded();
    await expect(page.locator('.collection-page .product-grid > li')).toHaveCount(48);
    if (width < 640) {
      await page.waitForTimeout(500);
      await expect(page.locator('.collection-page .product-grid > li')).toHaveCount(48);
    }
    await expect(page.locator('.collection-page a[rel="next"]')).toHaveCount(1);
  }
  checks.push(
    'Long cart price/quantity at 320/390/768/1440, compact RTL rail, paired collection links and pagination, fixed basket clearance',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(origin + '/');
  const search = page.locator('.shell-search-wrap');
  await expect(search).toHaveAttribute('data-mobile-expanded', 'false');
  await page.mouse.move(180, 300);
  await page.mouse.wheel(0, 450);
  await expect(search).toHaveAttribute('data-mobile-expanded', 'true');
  await page.mouse.wheel(0, -600);
  await expect(search).toHaveAttribute('data-mobile-expanded', 'false');
  await page.locator('.shell-search__mobile-trigger').click();
  await expect(page).toHaveURL(/\/search\/discover\/?(?:\?.*)?$/);
  await expect(page.locator('.search-discovery')).toHaveAttribute('data-search-hydrated', 'true');
  await expect(page.getByRole('heading', { name: 'عبارت‌های پیشنهادی' })).toBeVisible();
  await page.locator('.search-discovery__source summary').click();
  await expect(page.locator('.search-discovery__source p')).toContainText(
    'نه تعداد جستجوهای کاربران',
  );
  await page.locator('#storefront-search').fill('آزمون');
  await expect(page.locator('.search-discovery__results > li').first()).toContainText(
    'مشاهده همه نتایج برای «آزمون»',
  );
  await expect(page.locator('.search-discovery__explore')).toHaveCount(0);
  await page.locator('#storefront-search').fill('آ');
  await expect(page.locator('.search-discovery__results > li')).toHaveCount(0);
  await expect(page.getByText('برای مشاهده پیشنهادها حداقل دو حرف وارد کنید.')).toBeVisible();
  await page.reload();
  await expect(page.locator('#storefront-search')).toHaveValue('');
  checks.push(
    'Header scroll morph, dedicated Search Discovery navigation, query suggestions and minimum-length guard',
  );
  assert.deepEqual(errors, []);
  await writeFile(
    resolve(output, 'evidence.json'),
    JSON.stringify(
      {
        browser: browser.version(),
        source: 'synthetic DTO transport; no database/providers',
        checks,
      },
      null,
      2,
    ) + '\n',
  );
  console.log(
    'PASS UI/UX audit browser checks: ' + checks.length + ' groups; Chromium ' + browser.version(),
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
