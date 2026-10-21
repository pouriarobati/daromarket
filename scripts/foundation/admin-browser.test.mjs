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
    async function open() {
      const page = await browser.newPage();
      await page.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== new URL(origin).origin || url.pathname.startsWith('/api/'))
          return route.abort();
        return route.continue();
      });
      await page.goto(fixture);
      await page.waitForFunction(() =>
        window.reliability?.calls.some((c) => c.op === 'admin.order.get' && c.id === 'A'),
      );
      return page;
    }
    async function navigate(page, kind, id) {
      await page.evaluate(({ kind, id }) => window.reliability.navigate('/' + kind + '/' + id), {
        kind,
        id,
      });
      const op = kind === 'orders' ? 'admin.order.get' : 'admin.product.get';
      await page.waitForFunction(
        ({ op, id }) => window.reliability.calls.some((c) => c.op === op && c.id === id),
        { op, id },
      );
    }
    async function settle(page, kind, id, failure = false) {
      await page.evaluate(
        ({ kind, id, failure }) =>
          window.reliability.settle(
            kind === 'orders' ? 'admin.order.get' : 'admin.product.get',
            id,
            failure,
          ),
        { kind, id, failure },
      );
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
    }
    for (const kind of ['orders', 'products']) {
      await t.test(kind + ': late success cannot overwrite the latest record', async () => {
        const page = await open();
        try {
          if (kind === 'products') await navigate(page, kind, 'A');
          await navigate(page, kind, 'B');
          await settle(page, kind, 'B');
          await expect(page.locator('h1')).toContainText(
            kind === 'orders' ? 'ORDER-B' : 'PRODUCT-B',
          );
          await settle(page, kind, 'A');
          await expect(page.locator('h1')).toContainText(
            kind === 'orders' ? 'ORDER-B' : 'PRODUCT-B',
          );
        } finally {
          await page.close();
        }
      });
      await t.test(
        kind + ': old forms disappear before the next record loads and late failure is ignored',
        async () => {
          const page = await open();
          try {
            if (kind === 'products') await navigate(page, kind, 'A');
            await settle(page, kind, 'A');
            await expect(page.locator('h1')).toContainText(
              kind === 'orders' ? 'ORDER-A' : 'PRODUCT-A',
            );
            await navigate(page, kind, 'B');
            await expect(page.locator('main form')).toHaveCount(0);
            await navigate(page, kind, 'C');
            await settle(page, kind, 'C');
            await settle(page, kind, 'B', true);
            await expect(page.locator('h1')).toContainText(
              kind === 'orders' ? 'ORDER-C' : 'PRODUCT-C',
            );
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
