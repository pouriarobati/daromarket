import test from 'node:test';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect } from '@playwright/test';
const root = resolve(import.meta.dirname, '../..');
const requireAdmin = createRequire(resolve(root, 'apps/admin/package.json'));
const { createServer } = await import(pathToFileURL(requireAdmin.resolve('vite')).href);

await test('Admin record ownership under delayed requests', async (t) => {
  const server = await createServer({
    root: resolve(root, 'apps/admin'),
    server: { port: 0, host: '127.0.0.1', open: false },
  });
  await server.listen();
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const origin = server.resolvedUrls.local[0];
    const fixture = origin + 'test/browser/fixture.html';
    async function open(mode) {
      const page = await browser.newPage();
      await page.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== new URL(origin).origin || url.pathname.startsWith('/api/'))
          return route.abort();
        return route.continue();
      });
      await page.goto(fixture + (mode ? '?mode=' + mode : ''));
      if (mode) {
        await page.waitForFunction(() => Boolean(window.reliability));
        return page;
      }
      await page.waitForFunction(() =>
        window.reliability?.calls.some((c) => c.op === 'admin.order.get' && c.id === 'A'),
      );
      return page;
    }
    // Detail pages with record-scoped requests: route prefix, read operation, heading text.
    const kinds = {
      orders: { path: '/orders/', op: 'admin.order.get', title: (id) => 'ORDER-' + id },
      products: { path: '/products/', op: 'admin.product.get', title: (id) => 'PRODUCT-' + id },
      payments: { path: '/payments/', op: 'admin.payment.get', title: (id) => 'PAY-' + id },
      customers: { path: '/customers/', op: 'admin.customer.get', title: (id) => 'CUSTOMER-' + id },
      reviews: {
        path: '/content/reviews/',
        op: 'admin.review.get',
        title: (id) => 'REVIEWER-' + id,
      },
    };
    async function navigate(page, kind, id) {
      const { path, op } = kinds[kind];
      await page.evaluate((to) => window.reliability.navigate(to), path + id);
      await page.waitForFunction(
        ({ op, id }) => window.reliability.calls.some((c) => c.op === op && c.id === id),
        { op, id },
      );
    }
    async function settle(page, kind, id, failure = false) {
      await page.evaluate(({ op, id, failure }) => window.reliability.settle(op, id, failure), {
        op: kinds[kind].op,
        id,
        failure,
      });
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
    }
    for (const mode of ['csrf-failure', 'session-failure']) {
      await t.test(mode + ': recoverable error has bounded explicit retry', async () => {
        const page = await open(mode);
        try {
          await expect(page.getByRole('alert')).toBeVisible();
          await expect(page.getByRole('button', { name: 'تلاش مجدد' })).toBeVisible();
          expect(
            await page.evaluate(
              () =>
                window.reliability.calls.filter((c) => c.op === 'admin.identity.session').length,
            ),
          ).toBe(1);
          await page.evaluate(() => window.reliability.recover());
          await page.getByRole('button', { name: 'تلاش مجدد' }).click();
          await page.waitForFunction(() =>
            window.reliability.calls.some((c) => c.op === 'admin.order.get'),
          );
          await settle(page, 'orders', 'A');
          await expect(page.locator('h1')).toContainText('ORDER-A');
          expect(
            await page.evaluate(
              () =>
                window.reliability.calls.filter((c) => c.op === 'admin.identity.session').length,
            ),
          ).toBe(2);
          await expect(page.getByRole('alert')).toHaveCount(0);
        } finally {
          await page.close();
        }
      });
    }
    for (const mode of ['signed-out', 'signed-out-totp'])
      await t.test(mode + ': login and logout remain usable', async () => {
        const page = await open(mode);
        try {
          await expect(page.getByText('ورود کارکنان', { exact: true })).toBeVisible();
          await page.locator('input[name="identifier"]').fill('synthetic-staff');
          await page.locator('input[name="password"]').fill('synthetic-password');
          await page.getByRole('button', { name: 'ادامه ورود', exact: true }).click();
          if (mode === 'signed-out-totp') {
            await page.locator('input[name="totp"]').fill('123456');
            await page.getByRole('button', { name: 'تأیید کد', exact: true }).click();
          }
          await page.waitForFunction(() =>
            window.reliability.calls.some((c) => c.op === 'admin.order.get'),
          );
          await settle(page, 'orders', 'A');
          await expect(page.locator('h1')).toContainText('ORDER-A');
          await page.getByRole('button', { name: 'خروج', exact: true }).click();
          await expect(page.getByText('ورود کارکنان', { exact: true })).toBeVisible();
        } finally {
          await page.close();
        }
      });
    for (const kind of Object.keys(kinds)) {
      const { title } = kinds[kind];
      await t.test(kind + ': late success cannot overwrite the latest record', async () => {
        const page = await open();
        try {
          if (kind !== 'orders') await navigate(page, kind, 'A');
          await navigate(page, kind, 'B');
          await settle(page, kind, 'B');
          await expect(page.locator('h1')).toContainText(title('B'));
          await settle(page, kind, 'A');
          await expect(page.locator('h1')).toContainText(title('B'));
        } finally {
          await page.close();
        }
      });
      await t.test(
        kind + ': old forms disappear before the next record loads and late failure is ignored',
        async () => {
          const page = await open();
          try {
            if (kind !== 'orders') await navigate(page, kind, 'A');
            await settle(page, kind, 'A');
            await expect(page.locator('h1')).toContainText(title('A'));
            // Payment detail is read-only; every other detail page renders record forms.
            if (kind !== 'payments')
              expect(await page.locator('main form').count()).toBeGreaterThan(0);
            await navigate(page, kind, 'B');
            await expect(page.locator('main form')).toHaveCount(0);
            await navigate(page, kind, 'C');
            await settle(page, kind, 'C');
            await settle(page, kind, 'B', true);
            await expect(page.locator('h1')).toContainText(title('C'));
            await expect(page.getByRole('alert')).toHaveCount(0);
          } finally {
            await page.close();
          }
        },
      );
    }
  } finally {
    await browser?.close();
    await server.close();
  }
});
