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
  if (path.endsWith('/storefront/home')) return send({ sections: [], evaluatedAt: at });
  if (path.endsWith('/storefront/cart')) return send(cart);
  if (path.endsWith('/account/session')) return send(account);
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
    starts.push({ key: req.headers['idempotency-key'], body: raw });
    return starts.length === 1 ? send({ code: 'ServiceUnavailable' }, 503) : send(attempt, 201);
  }
  if (path.endsWith('/checkout/' + id)) return send(attempt);
  if (path.endsWith('/shipping-options')) return send({ items: [] });
  if (path.endsWith('/payment-methods')) return send({ methods: [], localSimulatorEnabled: false });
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
    'Quick PDP controls have a separate opaque area',
  );
  await page.screenshot({ path: resolve(output, 'qpdp-320-scrolled.png'), fullPage: true });
  await page.locator('.product-quick-view__close').click();
  await page.locator('.plp-filter-panel > summary').click();
  await expect(page.locator('.plp-filter-panel .mobile-sheet__close')).toBeVisible();
  await page.locator('.plp-filter-panel .mobile-sheet__close').click();
  await expect(page.locator('.plp-filter-panel')).not.toHaveAttribute('open', '');
  checks.push('320px scrolled Quick PDP control separation and explicit filter close');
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
  checks.push(
    'Localized visible checkout validation, canonical saved address and stable retry idempotency',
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
