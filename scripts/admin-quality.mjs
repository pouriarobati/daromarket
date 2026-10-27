import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  root as projectRoot,
  assertRuntime,
  localEnvironment,
  spawnCommand,
} from './foundation/process.mjs';
import { runWorkspace } from './foundation/workspace.mjs';
import { waitReady, closeChildren } from './foundation/applications.mjs';
import { analyzeVisualDiff } from './foundation/visual-diff.mjs';

assertRuntime();
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const qaApiPort = process.env.DARO_ADMIN_QA_API_PORT ?? '13100';
const qaAdminPort = process.env.DARO_ADMIN_QA_WEB_PORT ?? '14173';
if (
  ![qaApiPort, qaAdminPort].every((port) => /^\d{4,5}$/.test(port) && Number(port) <= 65535) ||
  qaApiPort === qaAdminPort
)
  throw new Error('Invalid or conflicting local Admin QA ports');
const baseUrl = 'http://localhost:' + qaAdminPort;
const updateBaselines = process.argv.includes('--update-baselines');
const skipVisualBaselines = process.argv.includes('--accessibility-only');
const visualAudit = process.argv.includes('--visual-audit');
if ([updateBaselines, skipVisualBaselines, visualAudit].filter(Boolean).length > 1)
  throw new Error('Choose only one visual mode at a time');
const baselineDir = resolve(root, 'apps/admin/test/visual-baselines');
const visualAuditDir = resolve(root, 'test-results/admin-visual-audit');
const visualAuditResults = [];
const requireFromApi = createRequire(new URL('../apps/api/package.json', import.meta.url));

async function assertPortAvailable(port) {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', () => reject(new Error('Admin QA port ' + port + ' is in use')));
    server.listen(Number(port), '127.0.0.1', resolve);
  });
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

// Do not provision fixture staff or accidentally audit an existing local app.
await Promise.all([assertPortAvailable(qaApiPort), assertPortAvailable(qaAdminPort)]);

for (const workspace of [
  'packages/api-contracts',
  'packages/api-client',
  'apps/api',
  'apps/admin',
]) {
  await runWorkspace(workspace, 'build');
}

const testEnvironment = await localEnvironment('test');
const qaEnvironment = {
  ...testEnvironment,
  DARO_ENV: 'development',
  DARO_DEV_DISABLE_STAFF_TOTP: 'true',
  DARO_ADMIN_ORIGIN: baseUrl,
  DARO_API_PORT: qaApiPort,
};
const { loadBackendConfig, assertTestDatabase } =
  await import('../apps/api/dist/config/environment.js');
const { loadSecurityConfig } = await import('../apps/api/dist/config/security.js');
const { createDatabase } = await import('../apps/api/dist/foundation/database.js');
const { provisionReferences } = await import('../apps/api/dist/workflows/provision.js');
const { provisionStaff } = await import('../apps/api/dist/modules/identity/application.js');
const { totp } = await import('../apps/api/dist/modules/identity/crypto.js');
const { permissions } = await import('../apps/api/dist/modules/identity/permissions.js');
const fixtureConfig = loadBackendConfig(testEnvironment);
assertTestDatabase(fixtureConfig.database, fixtureConfig.environment);
const security = loadSecurityConfig(qaEnvironment);
const database = createDatabase(fixtureConfig.database, () => {});
const seed = randomBytes(20);
const password = randomBytes(24).toString('base64url');
const identifier = 'admin-qa-' + randomUUID().slice(0, 8);

await provisionReferences(database.db, security.publicOrigin);
await provisionStaff(database.db, security, {
  identifier,
  displayName: 'Admin visual QA',
  password,
  totpSeed: seed,
  enrollmentCode: totp(seed, BigInt(Math.floor(Date.now() / 30000))),
  roles: [],
  additionalCapabilities: [...permissions],
  grantScope: [],
  reason: 'Isolated Admin accessibility and visual regression fixture',
});
await database.close();

const apiEnv = { ...qaEnvironment };
apiEnv.DARO_TRUST_PROXY_CIDRS = '127.0.0.1/32,::1/128';
delete apiEnv.DARO_MIGRATION_DB_URL;
delete apiEnv.DARO_TEST_MIGRATION_DB_URL;
const adminEnv = { ...(await localEnvironment('admin')) };
adminEnv.DARO_ADMIN_PORT = qaAdminPort;
adminEnv.DARO_API_ORIGIN = 'http://127.0.0.1:' + qaApiPort;

const children = [
  spawnCommand(process.execPath, ['apps/api/dist/main.js', 'api'], {
    cwd: projectRoot,
    env: apiEnv,
  }),
  spawnCommand(process.execPath, ['scripts/foundation/serve-admin.mjs'], {
    cwd: projectRoot,
    env: adminEnv,
  }),
];
const routes = [
  { name: 'dashboard', path: '/' },
  { name: 'products', path: '/catalog/products' },
  { name: 'home-template', path: '/merchandising/home-template' },
  { name: 'orders', path: '/orders' },
  { name: 'jobs', path: '/operations/jobs' },
  { name: 'data-quality', path: '/operations/data-quality' },
  { name: 'access', path: '/access' },
  { name: 'shipping', path: '/shipping' },
  { name: 'shipments', path: '/shipments' },
  { name: 'articles', path: '/content/articles' },
];

async function login(page) {
  await page.goto(baseUrl + '/', { waitUntil: 'networkidle' });
  await page.getByLabel('شناسه کاربری', { exact: true }).fill(identifier);
  await page.getByLabel('گذرواژه', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'ادامه ورود', exact: true }).click();
  const adminLayout = page.locator('.admin-layout');
  const totpInput = page.getByLabel('کد یک‌بارمصرف', { exact: true });
  await Promise.race([adminLayout.waitFor(), totpInput.waitFor()]);
  if (await totpInput.isVisible().catch(() => false)) {
    // Enrollment used the current TOTP counter; verification must use a newer one.
    await totpInput.fill(totp(seed, BigInt(Math.floor(Date.now() / 30000)) + 1n));
    const verifyPromise = page.waitForResponse((response) =>
      response.url().includes('/api/v1/admin/identity/challenge-verifications'),
    );
    await page.getByRole('button', { name: 'تأیید کد', exact: true }).click();
    const verify = await verifyPromise;
    if (!verify.ok())
      throw new Error('Admin QA login verification failed: HTTP ' + verify.status());
  }
  await adminLayout.waitFor();
}

async function auditPage(page, routeName, viewportName) {
  const issues = await page.evaluate(() => {
    const problems = [];
    const ids = new Map();
    for (const node of document.querySelectorAll('[id]')) {
      ids.set(node.id, (ids.get(node.id) ?? 0) + 1);
    }
    for (const [id, count] of ids) if (count > 1) problems.push('duplicate-id:' + id);
    for (const image of document.querySelectorAll('img')) {
      if (!image.hasAttribute('alt')) problems.push('image-missing-alt');
    }

    const controls = document.querySelectorAll('button,input,select,textarea,a[href]');
    for (const control of controls) {
      if (control.matches('[hidden],[aria-hidden="true"]')) continue;
      const labelledBy = control.getAttribute('aria-labelledby');
      const labelledText = labelledBy
        ? labelledBy
            .split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
        : '';
      const id = control.getAttribute('id');
      const explicitLabel = id
        ? (Array.from(document.querySelectorAll('label')).find((label) => label.htmlFor === id)
            ?.textContent ?? '')
        : '';
      const label = [
        control.getAttribute('aria-label'),
        labelledText,
        explicitLabel,
        control.closest('label')?.textContent,
        control.getAttribute('title'),
        control.textContent,
        control instanceof HTMLInputElement ? control.placeholder : '',
      ]
        .filter(Boolean)
        .join(' ')
        .trim();
      if (!label) problems.push('interactive-missing-name:' + control.tagName.toLowerCase());
    }

    if (document.documentElement.scrollWidth > window.innerWidth + 1) {
      problems.push('horizontal-overflow');
    }
    return problems;
  });
  if (issues.length) {
    throw new Error(routeName + '/' + viewportName + ': ' + issues.join(', '));
  }
}

async function assertMobileOperationalTable(page, routeName, viewportName) {
  if (!['mobile', 'compact'].includes(viewportName)) return;
  if (routeName === 'shipping') {
    const issues = await page.evaluate(() => {
      const table = document.querySelector('.shipping-rules__desktop');
      const cards = [...document.querySelectorAll('.shipping-rule-card')];
      const problems = [];
      if (!table || getComputedStyle(table).display !== 'none')
        problems.push('shipping-table-not-hidden');
      if (cards.length > 10) problems.push('shipping-mobile-page-size');
      for (const card of cards) {
        const rect = card.getBoundingClientRect();
        if (rect.width < 1 || rect.left < -1 || rect.right > window.innerWidth + 1)
          problems.push('shipping-card-offscreen');
      }
      if (document.documentElement.scrollWidth > window.innerWidth + 1)
        problems.push('shipping-horizontal-overflow');
      return problems;
    });
    assert.deepEqual(issues, [], 'Shipping mobile cards must be bounded and fully visible');
    return;
  }
  if (!['jobs', 'products'].includes(routeName)) return;
  const selector =
    routeName === 'jobs' ? '.data-table--job-operations' : '.data-table--catalog-products';
  const failures = await page.evaluate((tableSelector) => {
    const table = document.querySelector(tableSelector);
    if (!table) return ['mobile-operational-table-missing'];
    if (getComputedStyle(table).display !== 'block') return ['mobile-card-layout-not-active'];
    const rows = [...table.querySelectorAll('tbody tr')];
    if (!rows.length) return [];
    const bounds = (node) => node.getBoundingClientRect();
    const candidates = [...rows[0].querySelectorAll('td')];
    const issues = candidates.flatMap((node, index) => {
      const box = bounds(node);
      return box.width < 1 || box.left < -1 || box.right > window.innerWidth + 1
        ? ['offscreen-cell-' + index]
        : [];
    });
    if (table.parentElement.scrollWidth > table.parentElement.clientWidth + 2)
      issues.push('horizontal-scroll-required');
    if (tableSelector.includes('catalog-products')) {
      const action = rows[0].querySelector('a.table-action');
      if (!action || bounds(action).width < 1 || bounds(action).height < 44)
        issues.push('product-edit-action-not-visible-or-touch-sized');
    } else {
      const deadLetter = [...table.querySelectorAll('button.table-action')][0];
      if (deadLetter && (bounds(deadLetter).width < 1 || bounds(deadLetter).height < 44))
        issues.push('job-recovery-action-not-visible-or-touch-sized');
    }
    return issues;
  }, selector);
  assert.deepEqual(failures, [], routeName + ' mobile table must expose all cells and actions');
}

async function screenshot(page, routeName, viewportName) {
  const filename = routeName + '-' + viewportName + '.png';
  const target = resolve(baselineDir, filename);
  if (updateBaselines) {
    await page.screenshot({ path: target, fullPage: true, animations: 'disabled' });
    return;
  }
  const current = await page.screenshot({ fullPage: true, animations: 'disabled' });
  if (visualAudit) {
    // Audit every page without mutating approved golden snapshots. Keep screenshots
    // local and untracked; failed or absent baselines remain explicit blockers.
    await mkdir(visualAuditDir, { recursive: true });
    await writeFile(resolve(visualAuditDir, filename), current);
    if (!existsSync(target)) {
      visualAuditResults.push({ filename, status: 'missing_baseline' });
      return;
    }
    const sharp = requireFromApi('sharp');
    const reference = await readFile(target);
    const [referencePixels, currentPixels] = await Promise.all(
      [reference, current].map((png) =>
        sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
      ),
    );
    const pixels = ({ data, info }) => ({
      width: info.width,
      height: info.height,
      channels: info.channels,
      data,
    });
    const diagnostic = analyzeVisualDiff(pixels(referencePixels), pixels(currentPixels));
    visualAuditResults.push({
      filename,
      ...diagnostic,
      byteIdentical: Buffer.compare(reference, current) === 0,
    });
    return;
  }
  if (!existsSync(target)) throw new Error('Missing visual baseline: ' + filename);
  const baseline = await readFile(target);
  if (Buffer.compare(baseline, current) !== 0) {
    await mkdir(resolve(root, 'test-results'), { recursive: true });
    await writeFile(resolve(root, 'test-results/admin-visual-' + filename), current);
    throw new Error('Visual regression detected: ' + filename);
  }
}
async function assertApprovedSidebarPosition(page, viewportName) {
  const bounds = await page.evaluate(() => {
    const sidebar = document.querySelector('.admin-sidebar')?.getBoundingClientRect();
    const workspace = document.querySelector('.admin-workspace')?.getBoundingClientRect();
    return sidebar && workspace
      ? {
          sideLeft: sidebar.left,
          sideRight: sidebar.right,
          sideWidth: sidebar.width,
          workspaceRight: workspace.right,
          viewportWidth: window.innerWidth,
        }
      : null;
  });
  assert.ok(bounds, 'Admin shell and sidebar must be mounted');
  if (viewportName === 'desktop') {
    assert.ok(
      Math.abs(bounds.sideRight - bounds.viewportWidth) <= 1,
      'Admin sidebar must dock on the RIGHT per latest owner approval',
    );
    assert.ok(
      bounds.workspaceRight <= bounds.sideLeft + 1,
      'Admin content must clear right sidebar',
    );
    return;
  }
  assert.ok(
    bounds.sideLeft >= bounds.viewportWidth - 1,
    'Mobile sidebar must start fully offscreen to the RIGHT',
  );
  const menu = page.locator('.admin-menu-button');
  await menu.click();
  await page.waitForFunction(
    () =>
      Math.abs(
        document.querySelector('.admin-sidebar').getBoundingClientRect().right - window.innerWidth,
      ) <= 1,
  );
  assert.equal(await page.locator('.admin-layout--menu-open').count(), 1);
  assert.equal(
    await page.evaluate(() => document.body.style.overflow),
    'hidden',
    'Open mobile drawer must lock background scrolling',
  );
  const focusedInside = await page.evaluate(() =>
    document.querySelector('.admin-sidebar')?.contains(document.activeElement),
  );
  assert.equal(focusedInside, true, 'Focus enters the mobile sidebar');
  await page.keyboard.press('Shift+Tab');
  assert.equal(
    await page.evaluate(() =>
      document.querySelector('.admin-sidebar')?.contains(document.activeElement),
    ),
    true,
    'Shift+Tab must remain trapped in the mobile drawer',
  );
  await page.keyboard.press('Tab');
  assert.equal(
    await page.evaluate(() =>
      document.querySelector('.admin-sidebar')?.contains(document.activeElement),
    ),
    true,
    'Tab must remain trapped in the mobile drawer',
  );
  await page.keyboard.press('Escape');
  await page.waitForFunction(
    () =>
      document.querySelector('.admin-sidebar').getBoundingClientRect().left >=
      window.innerWidth - 1,
  );
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  assert.equal(await menu.evaluate((node) => node === document.activeElement), true);

  await menu.click();
  await page.waitForFunction(
    () =>
      Math.abs(
        document.querySelector('.admin-sidebar').getBoundingClientRect().right - window.innerWidth,
      ) <= 1,
  );
  // The left edge remains exposed behind the right-docked drawer.
  const viewport = page.viewportSize();
  assert.ok(viewport);
  await page.mouse.click(10, viewport.height / 2);
  await page.waitForFunction(
    () =>
      document.querySelector('.admin-sidebar').getBoundingClientRect().left >=
      window.innerWidth - 1,
  );
  assert.equal(await page.locator('.admin-layout--menu-open').count(), 0);
}

async function assertHomeComposerWorkflow(page, viewportName) {
  const composer = page.locator('.home-composer-add');
  await composer.waitFor();
  const before = await page.locator('.home-composer-row').count();

  async function addTemporarySection(name) {
    await composer.getByLabel('نوع سکشن').selectOption('category_row');
    await composer.getByLabel('عنوان سکشن (اختیاری)').fill(name);
    await composer.getByRole('button', { name: '+ افزودن سکشن' }).click();
    const row = page.locator('.home-composer-row').filter({ hasText: name });
    await row.waitFor();
    return row;
  }

  const first = await addTemporarySection('چیدمان آزمون نخست');
  assert.match(await first.textContent(), /تمام کتگوری‌های فعال/);
  await first.getByRole('button', { name: 'ویرایش', exact: true }).click();
  await first.locator('details[open]').waitFor();
  await first.getByRole('checkbox', { name: /نمایش سکشن/ }).uncheck();
  assert.equal(
    await first.evaluate((node) => node.classList.contains('home-composer-row--disabled')),
    true,
  );

  const second = await addTemporarySection('چیدمان آزمون دوم');
  assert.equal(await page.locator('.home-composer-row').count(), before + 2);
  const originalPositions = await page.locator('.home-composer-row__identity b').allTextContents();
  assert.ok(
    originalPositions.indexOf('چیدمان آزمون دوم') > originalPositions.indexOf('چیدمان آزمون نخست'),
  );
  await second.getByRole('button', { name: /به بالا/ }).click();
  const movedPositions = await page.locator('.home-composer-row__identity b').allTextContents();
  assert.ok(
    movedPositions.indexOf('چیدمان آزمون دوم') < movedPositions.indexOf('چیدمان آزمون نخست'),
  );

  if (visualAudit) {
    await page.screenshot({
      path: resolve(visualAuditDir, 'home-template-composer-demo-' + viewportName + '.png'),
      fullPage: true,
      animations: 'disabled',
    });
  }

  for (const name of ['چیدمان آزمون نخست', 'چیدمان آزمون دوم']) {
    page.once('dialog', (dialog) => void dialog.accept());
    await page
      .locator('.home-composer-row')
      .filter({ hasText: name })
      .getByRole('button', { name: /حذف بخش/ })
      .click();
  }
  assert.equal(await page.locator('.home-composer-row').count(), before);
  await page.getByRole('button', { name: 'لغو تغییرات' }).click();
  await page
    .locator('.status-badge--draft')
    .filter({ hasText: 'تغییر ذخیره‌نشده' })
    .waitFor({ state: 'detached' });
}

async function runViewport(browser, viewportName, viewport, targetRoutes = routes) {
  const context = await browser.newContext({
    viewport,
    locale: 'fa-IR',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const runtimeErrors = [];
  const failedAdminRequests = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 500 && new URL(response.url()).pathname.startsWith('/api/v1/admin/'))
      failedAdminRequests.push(response.status() + ' ' + new URL(response.url()).pathname);
  });

  await login(page);
  await assertApprovedSidebarPosition(page, viewportName);
  for (const route of targetRoutes) {
    await page.goto(baseUrl + route.path, { waitUntil: 'networkidle' });
    await page.locator('.admin-layout').waitFor();
    await auditPage(page, route.name, viewportName);
    await assertMobileOperationalTable(page, route.name, viewportName);
    if (!skipVisualBaselines) await screenshot(page, route.name, viewportName);
    if (route.name === 'home-template') await assertHomeComposerWorkflow(page, viewportName);
    if (route.name === 'shipping' && viewportName !== 'desktop') {
      const pager = page.getByRole('navigation', { name: 'صفحه‌بندی قوانین ارسال' });
      if ((await pager.count()) > 0) {
        const next = pager.getByRole('button', { name: 'صفحه بعد' });
        if (await next.isEnabled()) {
          const first = await page.locator('.shipping-rule-card').first().textContent();
          await next.click();
          const updated = await page.locator('.shipping-rule-card').first().textContent();
          assert.notEqual(
            updated,
            first,
            'Shipping pagination must replace the first page of cards',
          );
          await assertMobileOperationalTable(page, route.name, viewportName);
        }
      }
    }
  }

  if (runtimeErrors.length) throw new Error('Browser runtime errors: ' + runtimeErrors.join(' | '));
  if (failedAdminRequests.length)
    throw new Error('Admin HTTP 5xx responses: ' + failedAdminRequests.join(' | '));
  await context.close();
}

await mkdir(baselineDir, { recursive: true });
let browser;
try {
  await waitReady('http://127.0.0.1:' + qaApiPort + '/api/v1/health/ready', children);
  await waitReady('http://127.0.0.1:' + qaAdminPort, children);
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  await runViewport(browser, 'desktop', { width: 1440, height: 900 });
  await runViewport(browser, 'mobile', { width: 390, height: 844 });
  if (skipVisualBaselines) {
    await runViewport(
      browser,
      'compact',
      { width: 320, height: 740 },
      routes.filter((route) => ['jobs', 'products', 'shipping'].includes(route.name)),
    );
  }
  if (visualAudit) {
    const failures = visualAuditResults.filter(
      (row) => row.status !== 'pixel_match' || row.byteIdentical !== true,
    );
    const report = {
      mode: 'review_only_no_baselines_mutated',
      checked: visualAuditResults.length,
      failed: failures.length,
      results: visualAuditResults,
    };
    await writeFile(resolve(visualAuditDir, 'report.json'), JSON.stringify(report, null, 2));
    for (const row of visualAuditResults) {
      console.log(
        'VISUAL ' +
          row.filename +
          ': ' +
          row.status +
          (row.changedPercent === null || row.changedPercent === undefined
            ? ''
            : ' (' + row.changedPercent + '% changed)'),
      );
    }
    console.log(
      'Admin visual audit: ' +
        report.checked +
        ' screenshots; ' +
        report.failed +
        ' unapproved differences.',
    );
    console.log('Review local report: test-results/admin-visual-audit/report.json');
    // Report ALL mismatches, but do not weaken the release gate to a passing exit code.
    if (failures.length) process.exitCode = 1;
  } else {
    console.log(
      skipVisualBaselines
        ? 'PASS admin authenticated route accessibility only; visual regression NOT checked'
        : updateBaselines
          ? 'PASS admin accessibility checks and visual baselines updated'
          : 'PASS admin accessibility and visual regression checks',
    );
  }
} finally {
  if (browser) await browser.close();
  await closeChildren(children);
}
