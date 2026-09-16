import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { randomUUID, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { root, assertRuntime, localEnvironment } from './process.mjs';
import { launchApplications, waitReady, closeChildren } from './applications.mjs';
assertRuntime();
const testEnvironment = await localEnvironment('test');
const { loadBackendConfig, assertTestDatabase } =
  await import('../../apps/api/dist/config/environment.js');
const { loadSecurityConfig } = await import('../../apps/api/dist/config/security.js');
const { createDatabase } = await import('../../apps/api/dist/foundation/database.js');
const { provisionReferences } = await import('../../apps/api/dist/workflows/provision.js');
const { provisionStaff } = await import('../../apps/api/dist/modules/identity/application.js');
const { totp } = await import('../../apps/api/dist/modules/identity/crypto.js');
const { permissions } = await import('../../apps/api/dist/modules/identity/permissions.js');
const fixtureConfig = loadBackendConfig(testEnvironment);
assertTestDatabase(fixtureConfig.database, fixtureConfig.environment);
const security = loadSecurityConfig(testEnvironment),
  database = createDatabase(fixtureConfig.database, () => {});
const seed = randomBytes(20),
  password = randomBytes(24).toString('base64url'),
  suffix = randomUUID().slice(0, 8),
  identifier = 'e2e-' + suffix;
await provisionReferences(database.db, security.publicOrigin);
await provisionStaff(database.db, security, {
  identifier,
  displayName: 'Browser test operator',
  password,
  totpSeed: seed,
  enrollmentCode: totp(seed, BigInt(Math.floor(Date.now() / 30000)) - 1n),
  roles: [],
  additionalCapabilities: [...permissions],
  grantScope: [],
  reason: 'Isolated browser test fixture',
});
await database.close();
const services = await launchApplications({ test: true });
let browser;
try {
  for (const url of [
    'http://127.0.0.1:3100/api/v1/health/ready',
    'http://127.0.0.1:3101/health/ready',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:4173',
  ])
    await waitReady(url, services.children);
  const html = await (await fetch('http://127.0.0.1:3000/foundation/')).text();
  assert.match(html, /<main\b[^>]*>.*Daromarket foundation/);
  assert.match(html, /Service available/);
  assert.match(html, /noindex/);
  // The default is Playwright's pinned Chromium. An installed browser is never silently substituted.
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://localhost:3000/foundation/');
  await page.getByRole('heading', { name: 'Daromarket foundation' }).waitFor();
  await page.getByText('Service available', { exact: true }).waitFor();
  await page.goto('http://localhost:4173/foundation');
  await page.getByRole('heading', { name: 'Daromarket Admin' }).waitFor();
  await page.getByText('Service available', { exact: true }).waitFor();
  await page.goto('http://localhost:4173');
  await page.getByLabel('شناسه کاربری', { exact: true }).fill(identifier);
  await page.getByLabel('گذرواژه', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'ادامه ورود', exact: true }).click();
  await page
    .getByLabel('کد یک‌بارمصرف', { exact: true })
    .fill(totp(seed, BigInt(Math.floor(Date.now() / 30000))));
  await page.getByRole('button', { name: 'تأیید کد', exact: true }).click();
  await page.getByRole('heading', { name: 'کاتالوگ', exact: true }).waitFor();
  await page.locator('summary').filter({ hasText: 'برندها' }).click();
  const brand = page.getByRole('form', { name: 'ایجاد برند', exact: true });
  await brand.getByLabel('نام برند').fill('Brand ' + suffix);
  await brand.getByRole('button').click();
  await brand.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  await page.locator('summary').filter({ hasText: 'دسته‌بندی‌ها' }).click();
  const category = page.getByRole('form', { name: 'ایجاد دسته‌بندی', exact: true });
  await category.getByLabel('نام دسته‌بندی').fill('Category ' + suffix);
  await category.getByLabel('نامک دسته‌بندی').fill('e2e-' + suffix);
  await category.getByRole('button').click();
  await category.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  const create = page.getByRole('form', { name: 'ایجاد محصول', exact: true });
  await create.getByLabel('عنوان محصول').fill('محصول مرورگر ' + suffix);
  await create.locator('select[name=brand]').selectOption({ label: 'Brand ' + suffix });
  await create.locator('select[name=category]').selectOption({ label: 'Category ' + suffix });
  await create.getByRole('button').click();
  const sku = page.getByRole('form', { name: 'ایجاد SKU', exact: true });
  await sku.getByLabel('کد یکتای SKU').fill('E2E-' + suffix);
  await sku.getByRole('button').click();
  await page.getByRole('button', { name: 'فعال کردن SKU', exact: true }).click();
  await page.getByRole('button', { name: 'غیرفعال کردن SKU', exact: true }).waitFor();
  const price = page.getByRole('form', { name: 'ثبت قیمت', exact: true });
  await price.getByLabel('قیمت پایه به تومان').fill('1234.5');
  await price.getByLabel('دلیل تغییر قیمت').fill('Browser price test');
  await price.getByRole('button').click();
  await price.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  const inventory = page.getByRole('form', { name: 'ایجاد حساب موجودی', exact: true });
  await inventory.getByLabel('تعداد اولیه (صفر مجاز است)').fill('0');
  await inventory.getByLabel('دلیل اصلاح موجودی').fill('Zero stock browser test');
  await inventory.getByRole('button').click();
  await page.getByRole('form', { name: 'ثبت اصلاح موجودی', exact: true }).waitFor();
  const sharp = (
    await import(
      pathToFileURL(createRequire(resolve(root, 'apps/api/package.json')).resolve('sharp')).href
    )
  ).default;
  const image = await sharp({
    create: { width: 100, height: 80, channels: 3, background: '#ccd9de' },
  })
    .png()
    .toBuffer();
  const upload = page.getByRole('form', { name: 'بارگذاری تصویر', exact: true });
  await upload
    .getByLabel('فایل تصویر')
    .setInputFiles({ name: 'browser-test.png', mimeType: 'image/png', buffer: image });
  await upload.getByLabel('متن جایگزین تصویر').fill('تصویر محصول مرورگر');
  await upload.getByRole('button', { name: 'بارگذاری تصویر', exact: true }).click();
  await upload.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: 'انتخاب تصویر اصلی', exact: true }).click();
  const route = page.getByRole('form', { name: 'ثبت نشانی محصول', exact: true });
  await route.getByLabel('نامک محصول').fill('e2e-' + suffix);
  await route.getByRole('button').click();
  await page.getByRole('form', { name: 'ذخیره سئو', exact: true }).waitFor();
  const seo = page.getByRole('form', { name: 'ذخیره سئو', exact: true });
  await seo.getByLabel('عنوان سئو', { exact: true }).fill('سئوی مرورگر ' + suffix);
  await seo.getByLabel('توضیحات سئو', { exact: true }).fill('Backend metadata from browser test');
  await seo.getByLabel('اجازه نمایه‌سازی').check();
  await seo.getByRole('button').click();
  await seo.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  await page.getByRole('button', { name: 'انتشار محصول', exact: true }).click();
  await page.getByRole('button', { name: 'توقف انتشار', exact: true }).waitFor();
  const adminProductUrl = page.url();
  await mkdir(resolve(root, 'test-results'), { recursive: true });
  await page.screenshot({
    path: resolve(root, 'test-results/phase05-admin-desktop.png'),
    fullPage: true,
  });
  const productUrl = 'http://localhost:3000/product/e2e-' + suffix + '/';
  const pdp = await fetch(productUrl);
  assert.equal(pdp.status, 200);
  const pdpHtml = await pdp.text();
  assert.match(pdpHtml, new RegExp('سئوی مرورگر ' + suffix));
  assert.match(pdpHtml, /application\/ld\+json/);
  assert.match(pdpHtml, /ناموجود/);
  assert.doesNotMatch(pdpHtml, /"@type":"Offer"/);
  await page.goto(productUrl);
  await page.getByRole('heading', { name: 'محصول مرورگر ' + suffix, exact: true }).waitFor();
  assert.equal(
    await page
      .locator('img')
      .first()
      .evaluate((img) => img.complete && img.naturalWidth > 0),
    true,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: resolve(root, 'test-results/phase05-storefront-mobile.png'),
    fullPage: true,
  });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.goto('http://localhost:3000/product-category/e2e-' + suffix + '/');
  await page.getByRole('link', { name: 'محصول مرورگر ' + suffix, exact: true }).waitFor();
  assert.equal(
    (await fetch('http://localhost:3000/product/does-not-exist-' + suffix + '/')).status,
    404,
  );
  const adminLoadStarted = performance.now();
  await page.goto(adminProductUrl);
  await page.getByRole('button', { name: 'توقف انتشار', exact: true }).waitFor();
  console.log(
    'Admin Product detail navigation to loaded controls: ' +
      (performance.now() - adminLoadStarted).toFixed(1) +
      ' ms.',
  );
  const changedPrice = page.getByRole('form', { name: 'ثبت قیمت', exact: true });
  await changedPrice.getByLabel('قیمت پایه به تومان').fill('2500');
  await changedPrice.getByLabel('دلیل تغییر قیمت').fill('Current read after publication');
  await changedPrice.getByRole('button').click();
  await changedPrice.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  const adjustment = page.getByRole('form', { name: 'ثبت اصلاح موجودی', exact: true });
  await adjustment.locator('input[name=quantity]').fill('5');
  await adjustment.getByLabel('دلیل اصلاح موجودی').fill('Current availability after publication');
  await adjustment.getByRole('button').click();
  await adjustment.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  await page.screenshot({
    path: resolve(root, 'test-results/phase05-admin-mobile.png'),
    fullPage: true,
  });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.goto(productUrl);
  await page.getByText('موجود', { exact: true }).waitFor();
  assert.match(await page.content(), /۲۵٬۰۰۰/);
  await page.goto(adminProductUrl);
  await page.getByRole('button', { name: 'توقف انتشار', exact: true }).click();
  await page.getByRole('button', { name: 'انتشار محصول', exact: true }).waitFor();
  assert.equal((await fetch(productUrl)).status, 404);
  await page.getByRole('button', { name: 'انتشار محصول', exact: true }).click();
  await page.getByRole('button', { name: 'توقف انتشار', exact: true }).waitFor();
  await closeChildren([services.children[0]]);
  const outage = await fetch(productUrl);
  assert.equal(outage.status, 503);
  assert.match(outage.headers.get('cache-control'), /no-store/);
  assert.doesNotMatch(await outage.text(), new RegExp('محصول مرورگر ' + suffix));
  await page.goto('http://127.0.0.1:4173/missing');
  await page.getByText('Page not found', { exact: true }).waitFor();
  await mkdir(resolve(root, 'test-results'), { recursive: true });
  await page.screenshot({ path: resolve(root, 'test-results/admin-routing.png') });
  assert.deepEqual(errors, []);
  console.log(
    'PASS real Admin → catalog/media/price/inventory/SEO → publication → SSR PLP/PDP, zero stock, 404, responsive layout; Chromium ' +
      browser.version(),
  );
} finally {
  await browser?.close();
  await services.close();
}
