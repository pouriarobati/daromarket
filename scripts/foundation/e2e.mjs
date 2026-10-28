import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { randomUUID, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { root, assertRuntime, localEnvironment } from './process.mjs';
import { launchApplications, waitReady, closeChildren, e2ePorts } from './applications.mjs';
assertRuntime();
const testEnvironment = await localEnvironment('test');
const storefrontOrigin = `http://localhost:${e2ePorts.storefront}`;
const adminOrigin = `http://localhost:${e2ePorts.admin}`;
const apiLoopbackOrigin = `http://127.0.0.1:${e2ePorts.api}`;
const workerLoopbackOrigin = `http://127.0.0.1:${e2ePorts.worker}`;
const storefrontLoopbackOrigin = `http://127.0.0.1:${e2ePorts.storefront}`;
const adminLoopbackOrigin = `http://127.0.0.1:${e2ePorts.admin}`;
Object.assign(testEnvironment, {
  DARO_API_PORT: String(e2ePorts.api),
  DARO_WORKER_PORT: String(e2ePorts.worker),
  DARO_PUBLIC_ORIGIN: storefrontOrigin,
  DARO_ADMIN_ORIGIN: adminOrigin,
  DARO_MEDIA_ORIGIN: `http://localhost:${e2ePorts.api}`,
});
const { loadBackendConfig, assertTestDatabase } =
  await import('../../apps/api/dist/config/environment.js');
const { loadSecurityConfig } = await import('../../apps/api/dist/config/security.js');
const { createDatabase } = await import('../../apps/api/dist/foundation/database.js');
const { provisionReferences } = await import('../../apps/api/dist/workflows/provision.js');
const { provisionStaff } = await import('../../apps/api/dist/modules/identity/application.js');
const { totp } = await import('../../apps/api/dist/modules/identity/crypto.js');
const { permissions } = await import('../../apps/api/dist/modules/identity/permissions.js');

async function assertAccessibleCriticalPage(page, label) {
  const problems = await page.evaluate(() => {
    const visible = (element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return (
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        rect.width > 0 &&
        rect.height > 0
      );
    };
    const hasName = (element) => {
      const aria = element.getAttribute('aria-label')?.trim();
      if (aria) return true;
      const labelledBy = element.getAttribute('aria-labelledby')?.trim();
      if (labelledBy)
        return labelledBy
          .split(/\s+/)
          .every((id) => document.getElementById(id)?.textContent?.trim());
      if (element instanceof HTMLInputElement && element.type === 'hidden') return true;
      if (
        element instanceof HTMLInputElement ||
        element instanceof HTMLSelectElement ||
        element instanceof HTMLTextAreaElement
      ) {
        if (element.labels && element.labels.length > 0) return true;
        if (element.getAttribute('title')?.trim()) return true;
      }
      return Boolean(element.textContent?.trim() || element.getAttribute('title')?.trim());
    };

    const interactive = [
      ...document.querySelectorAll(
        'a[href],button,input:not([type="hidden"]),select,textarea,[role="button"],[role="link"],[role="checkbox"],[role="radio"],[role="switch"],[role="combobox"]',
      ),
    ].filter(visible);
    const unnamed = interactive
      .filter((element) => !hasName(element))
      .map((element) => ({
        tag: element.tagName,
        role: element.getAttribute('role'),
        id: element.id,
        className: typeof element.className === 'string' ? element.className : '',
      }))
      .slice(0, 20);

    const duplicateIds = [...document.querySelectorAll('[id]')]
      .map((element) => element.id)
      .filter((id, index, all) => id && all.indexOf(id) !== index)
      .filter((id, index, all) => all.indexOf(id) === index);

    const imagesWithoutAlt = [...document.querySelectorAll('img')]
      .filter((image) => !image.hasAttribute('alt'))
      .map((image) => image.getAttribute('src') ?? '')
      .slice(0, 20);

    return {
      unnamed,
      duplicateIds,
      imagesWithoutAlt,
      mainCount: document.querySelectorAll('main').length,
      h1Count: document.querySelectorAll('h1').length,
    };
  });
  assert.deepEqual(problems.unnamed, [], label + ': unnamed interactive controls');
  assert.deepEqual(problems.duplicateIds, [], label + ': duplicate ids');
  assert.deepEqual(problems.imagesWithoutAlt, [], label + ': image alt attributes');
  assert.equal(problems.mainCount, 1, label + ': exactly one main landmark');
  assert.equal(problems.h1Count, 1, label + ': exactly one h1');

  const candidateSelector =
    'main a[href], main button:not(:disabled), main input:not([type="hidden"]):not(:disabled), main select:not(:disabled), main textarea:not(:disabled)';
  const candidates = page.locator(candidateSelector);
  if ((await candidates.count()) > 0) {
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });

    let focus = null;
    for (let index = 0; index < 50 && !focus; index += 1) {
      await page.keyboard.press('Tab');
      focus = await page.evaluate((selector) => {
        const element = document.activeElement;
        if (!(element instanceof HTMLElement) || !element.matches(selector)) return null;
        const style = getComputedStyle(element);
        return {
          focusVisible: element.matches(':focus-visible'),
          outlineStyle: style.outlineStyle,
          outlineWidth: Number.parseFloat(style.outlineWidth),
        };
      }, candidateSelector);
    }

    assert.ok(focus, label + ': keyboard Tab reaches a main interactive control');
    assert.equal(focus.focusVisible, true, label + ': keyboard focus matches :focus-visible');
    assert.notEqual(
      focus.outlineStyle,
      'none',
      label + ': keyboard-focused control has visible outline',
    );
    assert.ok(
      focus.outlineWidth >= 2,
      label + ': keyboard-focused control outline is at least 2px',
    );
  }
}

const fixtureConfig = loadBackendConfig(testEnvironment);
assertTestDatabase(fixtureConfig.database, fixtureConfig.environment);
const security = loadSecurityConfig(testEnvironment),
  database = createDatabase(fixtureConfig.database, () => {});
const seed = randomBytes(20),
  password = randomBytes(24).toString('base64url'),
  suffix = randomUUID().slice(0, 8),
  identifier = 'e2e-' + suffix,
  customerPhone = '0912' + String(Date.now()).slice(-7);
await provisionReferences(database.db, security.publicOrigin);
await provisionStaff(database.db, security, {
  identifier,
  displayName: 'Browser test operator',
  password,
  totpSeed: seed,
  enrollmentCode: totp(seed, BigInt(Math.floor(Date.now() / 30000))),
  roles: [],
  additionalCapabilities: [...permissions],
  grantScope: [],
  reason: 'Isolated browser test fixture',
});
const shippingZoneId = randomUUID();
const shippingMethodId = randomUUID();
await database.db
  .insertInto('shipping_zone')
  .values({ id: shippingZoneId, name: 'E2E Tehran ' + suffix, status: 'active' })
  .execute();
await database.db
  .insertInto('shipping_zone_location')
  .values({
    id: randomUUID(),
    zone_id: shippingZoneId,
    province: 'تهران',
    city: 'تهران',
  })
  .execute();
await database.db
  .insertInto('shipping_method')
  .values({
    id: shippingMethodId,
    code: 'e2e_standard_' + suffix,
    name: 'ارسال استاندارد تست ' + suffix,
    status: 'active',
    tracking_enabled: true,
    eta_min_days: 1,
    eta_max_days: 2,
  })
  .execute();
await database.db
  .insertInto('shipping_rate')
  .values({
    id: randomUUID(),
    zone_id: shippingZoneId,
    method_id: shippingMethodId,
    amount_irr: '500000',
    free_over_irr: null,
    status: 'active',
  })
  .execute();
await database.close();
const services = await launchApplications({ test: true });
let browser;
try {
  for (const url of [
    apiLoopbackOrigin + '/api/v1/health/ready',
    workerLoopbackOrigin + '/health/ready',
    storefrontLoopbackOrigin + '',
    adminLoopbackOrigin + '',
  ])
    await waitReady(url, services.children);
  // Loopback-only local E2E endpoint; production transport policy is validated separately.
  const html = await (await fetch(storefrontLoopbackOrigin + '/foundation/')).text(); // nosemgrep: typescript.react.security.react-insecure-request.react-insecure-request
  assert.match(html, /<main\b[^>]*>.*Checking service/);
  assert.doesNotMatch(html, /Service available/);
  assert.match(html, /noindex/);
  // Default CI behavior remains Playwright's pinned Chromium. A system browser is opt-in
  // for constrained local environments where the Playwright CDN is unavailable.
  const executablePath = process.env.E2E_BROWSER_EXECUTABLE?.trim();
  const channel = process.argv.find((value) => value.startsWith('--channel='))?.slice(10);
  if (channel && !['chrome', 'msedge'].includes(channel))
    throw new Error('Unsupported browser channel');
  if (channel && executablePath)
    throw new Error('Choose either --channel or E2E_BROWSER_EXECUTABLE');
  browser = await chromium.launch({
    headless: true,
    ...(channel ? { channel } : executablePath ? { executablePath } : {}),
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // Requests still open at a failure point (with age) explain stalls that a timeout hides.
  const openRequests = new Map();
  page.on('request', (request) =>
    openRequests.set(request, {
      at: Date.now(),
      name: request.method() + ' ' + new URL(request.url()).pathname,
    }),
  );
  page.on('requestfinished', (request) => openRequests.delete(request));
  page.on('requestfailed', (request) => openRequests.delete(request));
  const stillOpen = () =>
    [...openRequests.values()].map(({ at, name }) => name + ' (' + (Date.now() - at) + 'ms)');
  await page.goto(storefrontOrigin + '/foundation/');
  await page.getByRole('heading', { name: 'Daromarket foundation' }).waitFor();
  await page.getByText('Service available', { exact: true }).waitFor();
  await page.goto(adminOrigin + '/foundation');
  await page.getByRole('heading', { name: 'Daromarket Admin' }).waitFor();
  await page.getByText('Service available', { exact: true }).waitFor();
  await page.goto(adminOrigin + '');
  await page.getByLabel('شناسه کاربری', { exact: true }).fill(identifier);
  await page.getByLabel('گذرواژه', { exact: true }).fill(password);
  const challengeResponsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.url().includes('/api/v1/admin/identity/challenges'),
  );
  const verifyResponsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      response.url().includes('/api/v1/admin/identity/challenge-verifications'),
  );
  await page.getByRole('button', { name: 'ادامه ورود', exact: true }).click();
  const challengeResponse = await challengeResponsePromise;
  assert.equal(challengeResponse.status(), 200);
  const nextAction = (await challengeResponse.json()).nextAction;
  if (nextAction === 'verify_totp') {
    // Enrollment consumed the current counter. Use the next counter accepted by
    // the bounded verifier so this browser login cannot replay enrollment MFA.
    await page
      .getByLabel('کد یک‌بارمصرف', { exact: true })
      .fill(totp(seed, BigInt(Math.floor(Date.now() / 30000)) + 1n));
    await page.getByRole('button', { name: 'تأیید کد', exact: true }).click();
  } else assert.equal(nextAction, 'complete_password_login');
  const verifyResponse = await verifyResponsePromise;
  assert.equal(verifyResponse.status(), 200);

  await page.goto(adminOrigin + '/catalog/brands/new');
  await page.getByRole('heading', { name: 'ایجاد برند', exact: true }).waitFor();
  await page.getByLabel('نام برند', { exact: true }).fill('Brand ' + suffix);
  await page.locator('input[name="slug"]').fill('e2e-brand-' + suffix);
  await page.getByRole('button', { name: 'ایجاد برند', exact: true }).click();
  await page.waitForURL(/\/catalog\/brands\/[0-9a-f-]+$/i);
  await page.getByRole('heading', { name: 'ویرایش برند', exact: true }).waitFor();

  const categorySharp = (
    await import(
      pathToFileURL(createRequire(resolve(root, 'apps/api/package.json')).resolve('sharp')).href
    )
  ).default;
  const categoryImage = await categorySharp({
    create: { width: 120, height: 120, channels: 3, background: '#91bcb1' },
  })
    .png()
    .toBuffer();
  async function openCategoryImageSection() {
    const section = page
      .locator('details.editor-section--collapsible')
      .filter({ has: page.locator('summary h2', { hasText: 'تصویر کتگوری' }) });
    if ((await section.getAttribute('open')) === null) {
      await section.locator('summary').click();
    }
  }
  async function selectCategoryImage() {
    await openCategoryImageSection();
    await page
      .locator('input[name="categoryImage"]')
      .setInputFiles({ name: 'category-test.png', mimeType: 'image/png', buffer: categoryImage });
  }
  async function verifyCategoryImage(created) {
    assert.ok(created.mediaAssetId, 'Creation must persist the uploaded image');
    await page.goto(adminOrigin + '/catalog/categories/' + created.id);
    await openCategoryImageSection();
    await page.getByRole('img', { name: 'پیش‌نمایش تصویر دسته‌بندی' }).waitFor();
    const save = page.getByRole('button', { name: 'ذخیره تغییرات', exact: true });
    const response = () =>
      page.waitForResponse(
        (r) => r.request().method() === 'PATCH' && r.url().endsWith('/categories/' + created.id),
      );
    let pending = response();
    await save.click();
    assert.equal(
      (await (await pending).json()).mediaAssetId,
      created.mediaAssetId,
      'Unchanged form preserves image',
    );
    await selectCategoryImage();
    pending = response();
    await save.click();
    const replaced = await (await pending).json();
    assert.ok(replaced.mediaAssetId);
    assert.notEqual(
      replaced.mediaAssetId,
      created.mediaAssetId,
      'Replacement persists a new media reference',
    );
    await page.reload();
    await openCategoryImageSection();
    await page.getByLabel('حذف تصویر فعلی هنگام ذخیره').check();
    pending = response();
    await save.click();
    assert.equal((await (await pending).json()).mediaAssetId, null);
    await page.reload();
    await page.getByRole('heading', { name: created.name, exact: true }).waitFor();
    assert.equal(await page.getByRole('img', { name: 'پیش‌نمایش تصویر دسته‌بندی' }).count(), 0);
  }
  await page.goto(adminOrigin + '/catalog/categories/new');
  await page.getByRole('heading', { name: 'ایجاد کتگوری', exact: true }).waitFor();
  await page.getByLabel('نام کتگوری', { exact: true }).fill('Category ' + suffix);
  await page.getByLabel('اسلاگ کتگوری', { exact: true }).fill('e2e-root-' + suffix);
  await selectCategoryImage();
  const rootCategoryResponse = page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/categories/root'),
  );
  await page.getByRole('button', { name: 'ایجاد کتگوری', exact: true }).click();
  await page.getByRole('heading', { name: 'کتگوری‌ها', exact: true }).waitFor();
  const rootCategory = await (await rootCategoryResponse).json();
  await verifyCategoryImage(rootCategory);

  await page.goto(adminOrigin + '/catalog/subcategories/new');
  await page.getByRole('heading', { name: 'ایجاد ساب‌کتگوری', exact: true }).waitFor();
  await page.getByLabel('نام ساب‌کتگوری', { exact: true }).fill('Subcategory ' + suffix);
  await page.getByLabel('اسلاگ ساب‌کتگوری', { exact: true }).fill('e2e-' + suffix);
  await page.locator('select[name="parentId"]').selectOption({ label: 'Category ' + suffix });
  await selectCategoryImage();
  const childCategoryResponse = page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/subcategories'),
  );
  await page.getByRole('button', { name: 'ایجاد ساب‌کتگوری', exact: true }).click();
  await page.getByRole('heading', { name: 'کتگوری‌ها', exact: true }).waitFor();
  const childCategory = await (await childCategoryResponse).json();
  await verifyCategoryImage(childCategory);

  await page.goto(adminOrigin + '/catalog/products/new');
  await page.getByRole('heading', { name: 'ایجاد محصول', exact: true }).waitFor();
  await page.getByLabel('عنوان محصول', { exact: true }).fill('محصول مرورگر ' + suffix);
  await page.locator('.product-form-optional > summary').click();
  await page.locator('select[name="brandId"]').selectOption({ label: 'Brand ' + suffix });
  await page.locator('input[name="priceToman"]').fill('1235');
  await page.locator('input[name="initialStock"]').fill('0');
  await page.locator('input[name="weightG"]').fill('450');
  await page
    .locator('input[name="weightEvidenceSource"]')
    .fill('E2E fixture warehouse gross package measurement: 450 grams');
  await page.locator('select[name="saleChannelMode"]').selectOption('online_and_in_store');
  await page
    .locator('select[name="subcategoryId"]')
    .selectOption({ label: 'Subcategory ' + suffix });
  await page.getByRole('button', { name: 'ایجاد محصول', exact: true }).click();
  await page.waitForURL(/\/products\/[0-9a-f-]+$/i, { timeout: 15000 }).catch(async () => {
    const invalidControls = await page
      .locator('input:invalid,select:invalid,textarea:invalid')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('name')));
    const errors = await page.locator('[role="alert"]').allTextContents();
    throw new Error(
      'Product creation did not navigate: ' +
        JSON.stringify({ url: page.url(), invalidControls, errors: errors.slice(0, 3) }),
    );
  });
  await page.getByRole('button', { name: 'فعال کردن SKU', exact: true }).click();
  await page.getByRole('button', { name: 'غیرفعال کردن SKU', exact: true }).waitFor();
  await page
    .locator('.sku-facts > div')
    .filter({ hasText: 'موجودی قابل ارائه' })
    .getByText('0', { exact: true })
    .waitFor();
  await page
    .locator('.sku-facts > div')
    .filter({ hasText: 'رزرو شده' })
    .getByText('0', { exact: true })
    .waitFor();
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
  await page.locator('#media > summary').click();
  await upload
    .getByLabel('فایل تصویر')
    .setInputFiles({ name: 'browser-test.png', mimeType: 'image/png', buffer: image });
  await upload.getByLabel('متن جایگزین تصویر').fill('تصویر محصول مرورگر');
  await upload.getByRole('button', { name: 'بارگذاری تصویر', exact: true }).click();
  await upload.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: 'انتخاب تصویر اصلی', exact: true }).click();
  await page.locator('#seo > summary').click();
  const route = page.getByRole('form', { name: 'تغییر نامک محصول', exact: true });
  await route.getByLabel('نامک محصول').fill('e2e-' + suffix);
  await route.getByRole('button').click();
  await route.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  await page.getByRole('form', { name: 'ذخیره سئو', exact: true }).waitFor();
  const seo = page.getByRole('form', { name: 'ذخیره سئو', exact: true });
  await seo.getByLabel('عنوان سئو', { exact: true }).fill('سئوی مرورگر ' + suffix);
  await seo.getByLabel('توضیحات سئو', { exact: true }).fill('Backend metadata from browser test');
  await seo.getByLabel('اجازه نمایه‌سازی').check();
  await seo.getByRole('button').click();
  await seo.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  const adminProductUrl = page.url();
  const productForm = page.getByRole('form', { name: 'ذخیره اطلاعات اصلی', exact: true });
  const activeToggle = productForm.getByLabel('فعال در فروشگاه', { exact: true });
  await activeToggle.waitFor();
  assert.equal(await activeToggle.isChecked(), true, 'new Products are active by default');
  await mkdir(resolve(root, 'test-results'), { recursive: true });
  await page.screenshot({
    path: resolve(root, 'test-results/phase05-admin-desktop.png'),
    fullPage: true,
  });
  const productUrl = storefrontOrigin + '/product/e2e-' + suffix + '/';
  const pdp = await fetch(productUrl);
  assert.equal(pdp.status, 200);
  const pdpHtml = await pdp.text();
  assert.doesNotMatch(pdpHtml, /Daromarket local CSR/);
  assert.match(pdpHtml, /noindex/);
  assert.match(pdpHtml, /<h1\b/);
  assert.match(pdpHtml, /application\/ld\+json/);
  assert.match(pdpHtml, /rel="canonical"/);
  const noJs = await browser.newContext({ javaScriptEnabled: false });
  const noJsPage = await noJs.newPage();
  await noJsPage.goto(productUrl, { waitUntil: 'domcontentloaded' });
  const noJsHeading = noJsPage.locator('.pdp h1');
  await noJsHeading.waitFor({ state: 'attached' });
  if (!(await noJsHeading.isVisible())) {
    const ancestors = await noJsHeading.evaluate((heading) => {
      const elements = [];
      for (let node = heading; node && elements.length < 10; node = node.parentElement) {
        const style = getComputedStyle(node);
        elements.push({
          tag: node.tagName,
          id: node.id,
          hidden: node.hidden,
          display: style.display,
          visibility: style.visibility,
        });
      }
      return elements;
    });
    throw new Error('No-JS PDP heading hidden: ' + JSON.stringify(ancestors));
  }
  await noJs.close();
  await page.goto(storefrontOrigin + '/search/discover');
  // Search suggestions are query-scoped: a previous response must disappear immediately
  // on input change, not merely after the next 180ms debounce or API round-trip.
  const suggestionEndpoint = '**/api/v1/storefront/search/suggestions**';
  await page.route(suggestionEndpoint, async (route) => {
    const term = new URL(route.request().url()).searchParams.get('q');
    const oldQuery = term === 'قبلی';
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        normalizedQuery: term,
        keywords: [oldQuery ? 'نتیجه قبلی' : 'نتیجه جدید'],
        products: [],
        categories: [],
        brands: [],
      }),
    });
  });
  const searchInput = page.locator('#storefront-search');
  await searchInput.fill('قبلی');
  await page.getByRole('link', { name: 'نتیجه قبلی' }).waitFor();
  await searchInput.fill('جدید');
  assert.equal(
    await page.getByRole('link', { name: 'نتیجه قبلی' }).count(),
    0,
    'Stale suggestions must vanish immediately after changing query',
  );
  const allResults = page.getByRole('link', { name: 'مشاهده همه نتایج برای «جدید»' });
  assert.equal(
    await page.locator('.search-discovery__results li').first().locator('a').getAttribute('href'),
    await allResults.getAttribute('href'),
    'All results must be option zero',
  );
  assert.match((await allResults.getAttribute('href')) ?? '', /\/search\?q=/);
  await page.getByRole('link', { name: 'نتیجه جدید' }).waitFor();
  await searchInput.fill('');
  await page.unroute(suggestionEndpoint);
  await page.goto(productUrl);
  await page.getByRole('heading', { name: 'محصول مرورگر ' + suffix, exact: true }).waitFor();
  await assertAccessibleCriticalPage(page, 'PDP');
  const primaryProductImage = page.locator('.pdp__gallery img').first();
  await primaryProductImage.waitFor({ state: 'visible' });
  const imageReady = await primaryProductImage.evaluate(async (img) => {
    if (img.complete) return img.naturalWidth > 0;
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 10_000);
      img.addEventListener(
        'load',
        () => {
          clearTimeout(timer);
          resolve(img.naturalWidth > 0);
        },
        { once: true },
      );
      img.addEventListener(
        'error',
        () => {
          clearTimeout(timer);
          resolve(false);
        },
        { once: true },
      );
    });
  });
  if (!imageReady) {
    const imageSource = await primaryProductImage.evaluate((img) => img.currentSrc || img.src);
    const imageStatus = await fetch(imageSource)
      .then((response) => response.status)
      .catch(() => 'network-error');
    const sourceUrl = new URL(imageSource);
    throw new Error(
      'PDP image failed: ' +
        JSON.stringify({ imageStatus, origin: sourceUrl.origin, pathname: sourceUrl.pathname }),
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: resolve(root, 'test-results/phase05-storefront-mobile.png'),
    fullPage: true,
  });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  const mobileNav = page.getByRole('navigation', { name: 'ناوبری اصلی موبایل' });
  await mobileNav.waitFor();
  assert.equal(await mobileNav.locator('.shell-mobile-nav__surface').count(), 0);
  const mobileNavGeometry = await page.evaluate(() => {
    const nav = document.querySelector('.shell-mobile-nav');
    const badge = document.querySelector('.shell-mobile-nav__brand');
    const items = [...document.querySelectorAll('.shell-mobile-nav__item')];
    const navRect = nav.getBoundingClientRect();
    const badgeRect = badge.getBoundingClientRect();
    return {
      cartCentered:
        Math.abs(
          items[2].getBoundingClientRect().left +
            items[2].getBoundingClientRect().width / 2 -
            window.innerWidth / 2,
        ) <= 3,
      flushBottom: Math.abs(navRect.bottom - window.innerHeight) <= 1,
      targets: items.every((item) => {
        const rect = item.getBoundingClientRect();
        return rect.width >= 44 && rect.height >= 44;
      }),
      flatOpaqueSurface: getComputedStyle(nav).backgroundColor !== 'rgba(0, 0, 0, 0)',
      centerWithinBar: badgeRect.top >= navRect.top - 1,
    };
  });
  assert.deepEqual(mobileNavGeometry, {
    cartCentered: true,
    flushBottom: true,
    targets: true,
    flatOpaqueSurface: true,
    centerWithinBar: true,
  });
  for (const width of [320, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await page.evaluate(() => {
      const nav = document.querySelector('.shell-mobile-nav');
      const items = [...nav.querySelectorAll('a')];
      const boxes = items.map((item) => item.getBoundingClientRect());
      const navBox = nav.getBoundingClientRect();
      const logoBox = nav.querySelector('.shell-mobile-nav__brand').getBoundingClientRect();
      const action = document.querySelector('.pdp-mobile-purchase');
      return {
        noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
        allTargets: boxes.every((box) => box.width >= 44 && box.height >= 44),
        allVisible: boxes.every((box) => box.left >= -1 && box.right <= window.innerWidth + 1),
        rtlOrder: boxes.every((box, index) => index === 0 || box.right < boxes[index - 1].right),
        noCenterRise: logoBox.top >= navBox.top - 1,
        noPdpCollision: !action || action.getBoundingClientRect().bottom <= navBox.top - 8,
        flushBottom: Math.abs(navBox.bottom - window.innerHeight) <= 1,
      };
    });
    assert.deepEqual(
      layout,
      {
        noOverflow: true,
        allTargets: true,
        allVisible: true,
        rtlOrder: true,
        noCenterRise: true,
        noPdpCollision: true,
        flushBottom: true,
      },
      'Flat mobile navigation must remain accessible without overflow at ' + width + 'px',
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() =>
    ['.shell-brand__logo', '.shell-mobile-nav__brand img'].every((selector) => {
      const element = document.querySelector(selector);
      return element instanceof HTMLImageElement && element.complete && element.naturalWidth > 0;
    }),
  );
  assert.equal(
    await mobileNav.locator('img[src="/icon.png"]').count(),
    1,
    'mobile home button must use the existing transparent approved brand emblem',
  );
  assert.deepEqual(
    await mobileNav
      .locator('a')
      .evaluateAll((anchors) => anchors.map((node) => node.getAttribute('href'))),
    ['/', '/categories', '/cart', '/blog', '/account'],
    'mobile bottom nav must retain the approved RTL order',
  );
  await page.locator('.shell-search-wrap[data-search-hydrated="true"]').waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(100);
  await page.mouse.wheel(0, 240);
  await page.waitForTimeout(100);
  await page.evaluate(() => window.scrollTo(0, 180));
  await page.waitForFunction(
    () =>
      document.querySelector('.shell-search-wrap')?.getAttribute('data-mobile-expanded') === 'true',
    null,
    { timeout: 4000 },
  );
  assert.equal(await page.locator('.shell-search__link').isVisible(), true);
  assert.equal(await page.locator('.shell-search__link').getAttribute('href'), '/search/discover/');
  const mobilePdpOverlap = await page.evaluate(() => {
    const action = document.querySelector('.pdp-mobile-purchase');
    const nav = document.querySelector('.shell-mobile-nav');
    return Boolean(
      action && nav && action.getBoundingClientRect().bottom > nav.getBoundingClientRect().top - 28,
    );
  });
  assert.equal(mobilePdpOverlap, false, 'mobile purchase action must not overlap navigation bar');
  await page.screenshot({
    path: resolve(root, 'test-results/approved-mobile-navigation.png'),
    fullPage: false,
  });
  assert.equal(
    await mobileNav
      .locator('a')
      .first()
      .textContent()
      .then((value) => value?.trim()),
    'دارومارکت',
  );
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const footerClearance = await page.evaluate(() => {
    const nav = document.querySelector('.shell-mobile-nav');
    const footerBottom = document.querySelector('.shell-footer__bottom');
    const rect = nav.getBoundingClientRect();
    return rect.top - footerBottom.getBoundingClientRect().bottom;
  });
  assert.ok(footerClearance >= 6, 'footer content must clear the opaque mobile navigation bar');
  // Regression for the browser-facing URLs reported by the owner (including
  // Next.js trailing slashes). 404 must come from the API's ownership guard,
  // not a missing Next route or an unhandled proxy failure. Never replay a
  // captured customer Cookie in this check.
  const unknownCheckout = randomUUID();
  for (const endpoint of ['shipping-options', 'result']) {
    const denied = await fetch(
      storefrontOrigin + '/api/checkout/' + unknownCheckout + '/' + endpoint + '/',
      { redirect: 'manual' },
    );
    assert.equal(denied.status, 404, endpoint + ' must deny a missing session/unknown attempt');
    assert.equal(denied.headers.get('cache-control'), 'no-store');
    assert.match(
      await denied.text(),
      /ResourceNotFound/,
      endpoint + ' must route through the API authorization guard, not Next 404',
    );
  }
  await page.goto(storefrontOrigin + '/categories');
  await page.getByRole('heading', { name: 'دسته‌بندی محصولات' }).waitFor();
  await assertAccessibleCriticalPage(page, 'Category directory');
  await page.goto(storefrontOrigin + '/product-category/e2e-' + suffix + '/');
  await page.getByRole('link', { name: 'محصول مرورگر ' + suffix, exact: true }).waitFor();
  const missingProduct = await fetch(storefrontOrigin + '/product/does-not-exist-' + suffix + '/');
  assert.ok(
    [200, 404].includes(missingProduct.status),
    'missing product uses Next not-found semantics',
  );
  const missingProductHtml = await missingProduct.text();
  if (missingProduct.status === 200)
    assert.match(
      missingProductHtml,
      /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i,
      'streamed not-found responses must be noindex',
    );
  const adminLoadStarted = performance.now();
  await page.goto(adminProductUrl);
  const editProductForm = page.getByRole('form', { name: 'ذخیره اطلاعات اصلی', exact: true });
  const editActiveToggle = editProductForm.getByLabel('فعال در فروشگاه', { exact: true });
  await editActiveToggle.waitFor();
  console.log(
    'Admin Product detail navigation to loaded controls: ' +
      (performance.now() - adminLoadStarted).toFixed(1) +
      ' ms.',
  );
  await editActiveToggle.uncheck();
  await editProductForm.getByRole('button', { name: 'ذخیره اطلاعات اصلی', exact: true }).click();
  await editProductForm.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  const inactiveApi = await fetch(
    apiLoopbackOrigin +
      '/api/v1/storefront/products/' +
      new URL(adminProductUrl).pathname.split('/').at(-1),
  );
  assert.equal(inactiveApi.status, 404, 'inactive Product must be denied by the authoritative API');
  const inactivePage = await fetch(productUrl);
  assert.ok([200, 404].includes(inactivePage.status));
  const inactiveHtml = await inactivePage.text();
  if (inactivePage.status === 200)
    assert.match(inactiveHtml, /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i);
  assert.doesNotMatch(inactiveHtml, /class="[^"]*\bpdp\b/);
  assert.doesNotMatch(inactiveHtml, /application\/ld\+json/);
  await editActiveToggle.check();
  await editProductForm.getByRole('button', { name: 'ذخیره اطلاعات اصلی', exact: true }).click();
  await editProductForm.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  assert.equal((await fetch(productUrl)).status, 200, 'reactivated Product returns to Storefront');
  const changedPrice = page.getByRole('form', { name: 'ثبت قیمت', exact: true });
  await changedPrice.getByLabel('قیمت پایه به تومان').fill('2500');
  await changedPrice.getByLabel('دلیل تغییر قیمت').fill('Current read after product activation');
  await changedPrice.getByRole('button').click();
  await changedPrice.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  const adjustment = page.getByRole('form', { name: 'ثبت اصلاح موجودی', exact: true });
  await adjustment.locator('input[name=quantity]').fill('5');
  await adjustment
    .getByLabel('دلیل اصلاح موجودی')
    .fill('Current availability after product activation');
  await adjustment.getByRole('button').click();
  await adjustment.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  await page.screenshot({
    path: resolve(root, 'test-results/phase05-admin-mobile.png'),
    fullPage: true,
  });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.goto(productUrl);
  await page.getByText('موجود', { exact: true }).waitFor();
  assert.match(await page.content(), /۲٬۵۰۰/);

  // Full customer purchase path through durable order creation.
  await page.getByRole('button', { name: 'افزودن به سبد خرید', exact: true }).waitFor();
  const cartResponses = [];
  let resolveCartMutation;
  const cartMutationObserved = new Promise((resolve) => {
    resolveCartMutation = resolve;
  });
  const captureCartResponse = (response) => {
    if (response.request().method() !== 'POST') return;
    const pathname = new URL(response.url()).pathname.replace(/\/+$/, '') || '/';
    if (!pathname.startsWith('/api/cart')) return;
    cartResponses.push({ pathname, status: response.status() });
    if (pathname === '/api/cart/items') resolveCartMutation();
  };
  page.on('response', captureCartResponse);
  await page.getByRole('button', { name: 'افزودن به سبد خرید', exact: true }).click();
  await Promise.race([cartMutationObserved, page.waitForTimeout(5000)]);
  page.off('response', captureCartResponse);
  const ensureCartResponse = cartResponses.find((response) => response.pathname === '/api/cart');
  const addToCartResponse = cartResponses.find(
    (response) => response.pathname === '/api/cart/items',
  );
  assert.ok(
    ensureCartResponse,
    'cart bootstrap response missing: ' + JSON.stringify(cartResponses),
  );
  assert.ok(
    [200, 201].includes(ensureCartResponse.status),
    'cart bootstrap failed: ' + JSON.stringify(cartResponses),
  );
  assert.ok(addToCartResponse, 'cart item response missing: ' + JSON.stringify(cartResponses));
  assert.equal(addToCartResponse.status, 200);
  const quantityControl = page.locator('.cart-action__stepper').first();
  await quantityControl.waitFor();
  await quantityControl.getByRole('button', { name: 'افزایش تعداد', exact: true }).click();
  await page.locator('.shell-mobile-nav__badge').filter({ hasText: '۲' }).waitFor();
  await quantityControl.getByRole('button', { name: 'کاهش تعداد', exact: true }).click();
  await page.locator('.shell-mobile-nav__badge').filter({ hasText: '۱' }).waitFor();
  await page.goto(storefrontOrigin + '/login');
  await page.getByLabel('شماره موبایل', { exact: true }).fill(customerPhone);
  await page.getByRole('button', { name: 'دریافت کد ورود', exact: true }).click();
  const developmentCode = (await page.locator('.account-dev-code b').textContent())?.trim();
  assert.match(developmentCode ?? '', /^[0-9]{6}$/);
  await page.getByLabel('کد ۶ رقمی', { exact: true }).fill(developmentCode);
  await page.getByRole('button', { name: 'ورود', exact: true }).click();
  await page
    .getByRole('heading', { name: 'حساب کاربری من', exact: true })
    .waitFor({ timeout: 12000 })
    .catch(async () => {
      const headings = await page.getByRole('heading').allTextContents();
      const alerts = await page.locator('[role="alert"]').allTextContents();
      throw new Error(
        'Account login not confirmed: ' +
          JSON.stringify({
            url: page.url(),
            headings: headings.slice(0, 8),
            alerts: alerts.slice(0, 4),
          }),
      );
    });
  await page.getByRole('heading', { name: 'اطلاعات شخصی', exact: true }).waitFor();
  assert.equal(await page.locator('#restock').count(), 0, 'deferred restock UI is hidden');

  await page.goto(storefrontOrigin + '/cart');
  await page.getByRole('heading', { name: 'سبد خرید', exact: true }).waitFor();
  await page.locator('.cart-line__media img').waitFor();
  await assertAccessibleCriticalPage(page, 'Cart');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    false,
  );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('link', { name: 'ادامه فرایند خرید', exact: true }).click();
  await page.getByLabel('نام و نام خانوادگی', { exact: true }).fill('مشتری تست ' + suffix);
  await page.getByLabel('شماره موبایل', { exact: true }).fill(customerPhone);
  await page.getByLabel('استان', { exact: true }).selectOption({ label: 'تهران' });
  await page.getByLabel('شهر', { exact: true }).selectOption({ label: 'تهران' });
  await page.getByLabel('آدرس', { exact: true }).fill('خیابان تست، پلاک ۱');
  await page.locator('input[name="postalCode"]').fill('1234567890');
  await page.getByRole('button', { name: 'تأیید اطلاعات و انتخاب ارسال', exact: true }).click();
  await page.waitForURL(/\/checkout\/[0-9a-f-]+\/?$/i, { timeout: 15000 }).catch(async () => {
    const invalidControls = await page
      .locator('input:invalid,select:invalid,textarea:invalid')
      .evaluateAll((nodes) =>
        nodes.map((node) => ({ name: node.getAttribute('name'), message: node.validationMessage })),
      );
    const alerts = await page.locator('[role="alert"]').allTextContents();
    throw new Error(
      'Checkout start failed: ' +
        JSON.stringify({ url: page.url(), invalidControls, alerts: alerts.slice(0, 3) }),
    );
  });
  await page.getByRole('heading', { name: 'ارسال و مرور سفارش', exact: true }).waitFor();
  await assertAccessibleCriticalPage(page, 'Checkout shipping');
  await page.getByRole('button', { name: new RegExp('ارسال استاندارد تست ' + suffix) }).click();
  await page.getByText('آماده ثبت سفارش', { exact: true }).waitFor();
  await assertAccessibleCriticalPage(page, 'Checkout review');

  // The server commits, but the first response is lost before the browser receives it.
  let lostOrder;
  let lostOrderStatus = null;
  const recoveryStatuses = [];
  // Timings and still-open browser requests explain a recovery that never completes.
  const clickedAt = Date.now();
  const timeline = [];
  const mark = (event) => timeline.push(event + '@' + (Date.now() - clickedAt) + 'ms');
  const orderRoute = /\/api\/checkout\/[0-9a-f-]+\/order\/?$/i;
  await page.route(
    orderRoute,
    async (route) => {
      mark('order-intercepted');
      const response = await route.fetch();
      lostOrderStatus = response.status();
      mark('order-' + lostOrderStatus);
      // An unexpected status must reach the page instead of throwing inside the
      // handler, which would leave the request pending and hide the cause.
      if (lostOrderStatus !== 201) return route.fulfill({ response });
      lostOrder = await response.json();
      await route.abort('failed');
      mark('order-aborted');
    },
    { times: 1 },
  );
  const resultPath = /\/api\/checkout\/[0-9a-f-]+\/result\/?$/i;
  page.on('request', (request) => {
    if (resultPath.test(new URL(request.url()).pathname)) mark('result-requested');
  });
  page.on('response', (response) => {
    if (resultPath.test(new URL(response.url()).pathname)) {
      recoveryStatuses.push(response.status());
      mark('result-' + response.status());
    }
  });
  await page.getByRole('button', { name: 'ثبت سفارش', exact: true }).click();
  await page
    .getByRole('heading', { name: 'سفارش ثبت شد', exact: true })
    .waitFor()
    .catch(async () => {
      throw new Error(
        'Lost-response order recovery not confirmed: ' +
          JSON.stringify({
            url: page.url(),
            lostOrderStatus,
            recoveryStatuses,
            timeline,
            openRequests: stillOpen(),
            alerts: (await page.locator('[role="alert"]').allTextContents()).slice(0, 4),
            headings: (await page.getByRole('heading').allTextContents()).slice(0, 8),
          }),
      );
    });
  assert.equal(lostOrderStatus, 201, 'server committed order before the response was lost');
  assert.ok(lostOrder, 'server committed order before the response was lost');
  console.log('Lost-response recovery timeline: ' + timeline.join(', '));
  await page.getByText(lostOrder.orderNumber, { exact: true }).waitFor();

  // Reload proves the recovery cookie can restore the committed result without replaying POST.
  await page.reload();
  await page.getByRole('heading', { name: 'سفارش ثبت شد', exact: true }).waitFor();
  await page.getByText(lostOrder.orderNumber, { exact: true }).waitFor();

  await page.goto(storefrontOrigin + '/account');
  await page.getByRole('heading', { name: 'حساب کاربری من', exact: true }).waitFor();
  await page.getByText('سفارش ' + lostOrder.orderNumber, { exact: true }).waitFor();
  await page.getByText(/پرداخت‌نشده/).waitFor();

  // Admin cancellation exercises the order state machine and reservation release.
  await page.goto(adminOrigin + '/orders/' + lostOrder.orderId);
  await page
    .getByRole('heading', { name: 'سفارش ' + lostOrder.orderNumber, exact: true })
    .waitFor();
  await page
    .getByLabel('دلیل لغو / بازپرداخت', { exact: true })
    .fill('E2E cancellation validation');
  await page
    .getByText(/تأیید می‌کنم این عملیات/)
    .locator('input')
    .check();
  const cancelResponsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      /\/api\/v1\/admin\/orders\/[0-9a-f-]+\/cancel$/i.test(new URL(response.url()).pathname),
  );
  await page.getByRole('button', { name: 'لغو سفارش', exact: true }).click();
  const cancelResponse = await cancelResponsePromise;
  assert.equal(cancelResponse.status(), 200);

  const commerceDatabase = createDatabase(fixtureConfig.database, () => {});
  const cancelledOrder = await commerceDatabase.db
    .selectFrom('commerce_order')
    .select(['status', 'payment_status'])
    .where('id', '=', lostOrder.orderId)
    .executeTakeFirstOrThrow();
  assert.equal(cancelledOrder.status, 'cancelled');
  assert.equal(cancelledOrder.payment_status, 'unpaid');
  const reservation = await commerceDatabase.db
    .selectFrom('inventory_reservation')
    .select(['state'])
    .where('order_id', '=', lostOrder.orderId)
    .executeTakeFirstOrThrow();
  assert.equal(reservation.state, 'released');

  // Customer reviews: a delivered buyer submits through the PDP form; it waits for moderation.
  const purchase = await commerceDatabase.db
    .selectFrom('commerce_order as o')
    .innerJoin('commerce_order_line as l', 'l.order_id', 'o.id')
    .select(['o.customer_id', 'l.product_id'])
    .where('o.id', '=', lostOrder.orderId)
    .executeTakeFirstOrThrow();
  const deliveredOrderId = randomUUID();
  await commerceDatabase.db
    .insertInto('commerce_order')
    .values({
      id: deliveredOrderId,
      order_number: 'E2E-REVIEW-' + suffix.toUpperCase().replace(/[^A-Z0-9]/g, ''),
      customer_id: purchase.customer_id,
      status: 'delivered',
      payment_status: 'paid',
      fulfillment_status: 'delivered',
      subtotal_irr: '100000',
      total_irr: '100000',
    })
    .execute();
  await commerceDatabase.db
    .insertInto('commerce_order_line')
    .values({
      id: randomUUID(),
      order_id: deliveredOrderId,
      product_id: purchase.product_id,
      title: 'E2E delivered review item',
      quantity: 1,
      unit_price_irr: '100000',
      line_total_irr: '100000',
      position: 0,
    })
    .execute();
  await page.goto(productUrl);
  const reviewForm = page.locator('form.customer-review');
  await reviewForm.getByRole('heading', { name: 'نظر خود را بنویسید', exact: true }).waitFor();
  await reviewForm.getByRole('radio', { name: /عالی/ }).check();
  await reviewForm.getByLabel('متن نظر', { exact: true }).fill('بسته‌بندی سالم بود و زود رسید.');
  await reviewForm.getByLabel('نام نمایشی', { exact: true }).fill('خریدار آزمون');
  const reviewResponsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname.startsWith('/api/customer-reviews/'),
  );
  await reviewForm.getByRole('button', { name: 'ثبت نظر', exact: true }).click();
  assert.equal((await reviewResponsePromise).status(), 200);
  await reviewForm.getByText(/پس از تأیید کارشناسان نمایش داده می‌شود/).waitFor();
  await reviewForm.getByRole('button', { name: 'ذخیره تغییرات', exact: true }).waitFor();
  const storedReview = await commerceDatabase.db
    .selectFrom('product_review')
    .select(['publication_status', 'rating', 'reviewer_display_name', 'verified_purchase'])
    .where('product_id', '=', purchase.product_id)
    .where('customer_id', '=', purchase.customer_id)
    .executeTakeFirstOrThrow();
  assert.deepEqual(storedReview, {
    publication_status: 'pending',
    rating: 5,
    reviewer_display_name: 'خریدار آزمون',
    verified_purchase: true,
  });
  await page.goto(storefrontOrigin + '/account#reviews');
  const accountReviews = page.locator('#reviews');
  await accountReviews.getByRole('heading', { name: 'نظرهای ثبت‌شده', exact: true }).waitFor();
  await accountReviews
    .getByText(/در انتظار بررسی/)
    .first()
    .waitFor();
  await accountReviews.getByRole('link', { name: 'ویرایش نظر', exact: true }).first().waitFor();
  await commerceDatabase.close();

  await page.goto(adminProductUrl);
  const finalProductForm = page.getByRole('form', { name: 'ذخیره اطلاعات اصلی', exact: true });
  await finalProductForm.getByLabel('فعال در فروشگاه', { exact: true }).uncheck();
  await finalProductForm.getByRole('button', { name: 'ذخیره اطلاعات اصلی', exact: true }).click();
  await finalProductForm.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  const unpublishedProduct = await fetch(productUrl);
  assert.ok(
    [200, 404].includes(unpublishedProduct.status),
    'unpublished product uses Next not-found semantics',
  );
  const unpublishedProductHtml = await unpublishedProduct.text();
  if (unpublishedProduct.status === 200)
    assert.match(
      unpublishedProductHtml,
      /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i,
      'streamed unpublished responses must be noindex',
    );
  await finalProductForm.getByLabel('فعال در فروشگاه', { exact: true }).check();
  await finalProductForm.getByRole('button', { name: 'ذخیره اطلاعات اصلی', exact: true }).click();
  await finalProductForm.getByRole('status').filter({ hasText: 'ذخیره شد' }).waitFor();
  await closeChildren([services.children[0]]);
  const outage = await fetch(productUrl);
  assert.equal(outage.status, 503);
  assert.match(outage.headers.get('cache-control'), /no-store/);
  assert.doesNotMatch(await outage.text(), new RegExp('محصول مرورگر ' + suffix));
  await page.goto(adminLoopbackOrigin + '/missing');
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
  // Synthetic shipping fixtures belong to this E2E run, not to Integration.
  // Retire only our own rate/method/zone so stale options do not accumulate.
  const fixtureCleanup = createDatabase(fixtureConfig.database, () => {});
  try {
    await fixtureCleanup.db
      .updateTable('shipping_rate')
      .set({ status: 'inactive', updated_at: new Date() })
      .where('method_id', '=', shippingMethodId)
      .where('status', '!=', 'inactive')
      .execute();
    await fixtureCleanup.db
      .updateTable('shipping_method')
      .set({ status: 'inactive', updated_at: new Date() })
      .where('id', '=', shippingMethodId)
      .where('status', '!=', 'inactive')
      .execute();
    await fixtureCleanup.db
      .updateTable('shipping_zone')
      .set({ status: 'inactive', updated_at: new Date() })
      .where('id', '=', shippingZoneId)
      .where('status', '!=', 'inactive')
      .execute();
  } catch (error) {
    console.error('E2E shipping fixture cleanup failed:', error);
    process.exitCode = 1;
  } finally {
    await fixtureCleanup.close();
  }
}
