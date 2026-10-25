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
    await t.test(
      'order note survives the async form boundary and appears after refresh',
      async () => {
        const page = await open();
        try {
          await settle(page, 'orders', 'A');
          await page.locator('textarea[name="body"]').fill('Synthetic operational note');
          await page.getByRole('button', { name: 'ثبت یادداشت', exact: true }).click();
          await page.waitForFunction(
            () =>
              window.reliability.calls.filter((call) => call.op === 'admin.order.get').length === 2,
          );
          await settle(page, 'orders', 'A');
          await expect(
            page.getByRole('status').filter({ hasText: 'یادداشت ثبت شد.' }),
          ).toBeVisible();
          await expect(page.locator('.timeline-list')).toContainText([
            'Synthetic operational note',
          ]);
          await expect(page.locator('textarea[name="body"]')).toHaveValue('');
        } finally {
          await page.close();
        }
      },
    );
    await t.test(
      'order note permission failure remains beside the form and preserves the draft',
      async () => {
        const page = await open('note-denied');
        try {
          await page.waitForFunction(() =>
            window.reliability.calls.some((call) => call.op === 'admin.order.get'),
          );
          await settle(page, 'orders', 'A');
          await page.locator('textarea[name="body"]').fill('Unsubmitted draft');
          await page.getByRole('button', { name: 'ثبت یادداشت', exact: true }).click();
          await expect(page.getByRole('status').filter({ hasText: 'اجازه' })).toBeVisible();
          await expect(page.locator('textarea[name="body"]')).toHaveValue('Unsubmitted draft');
        } finally {
          await page.close();
        }
      },
    );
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

    // Money screens: the request must carry exactly the amount the operator typed.
    const sent = (page, op) =>
      page.evaluate((op) => window.reliability.calls.filter((c) => c.op === op), op);
    async function openPage(path) {
      const page = await open();
      await page.evaluate((to) => window.reliability.navigate(to), path);
      return page;
    }
    async function openPricingTimeline() {
      const page = await openPage('/pricing');
      await page.getByRole('button', { name: /باز کردن Timeline قیمت Pricing product/ }).click();
      await page.locator('input[name="sellingToman"]').waitFor();
      return page;
    }
    await t.test('pricing: Persian digits schedule the exact Toman amounts', async () => {
      const page = await openPricingTimeline();
      try {
        await page.locator('input[name="sellingToman"]').fill('۱۲۵۰۰۰');
        await page.locator('input[name="comparisonToman"]').fill('٢٥٠٠٠٠');
        await page.locator('input[name="reason"]').fill('Persian keyboard price change');
        await page.getByRole('button', { name: 'تأیید و زمان‌بندی قیمت', exact: true }).click();
        await expect(page.getByText('تغییر قیمت زمان‌بندی شد.', { exact: true })).toBeVisible();
        const [call] = await sent(page, 'admin.price.schedule');
        expect(call.id).toBe('timeline-1');
        expect(call.version).toBe('3');
        expect(call.body).toMatchObject({
          skuId: 'sku-1',
          sellingToman: '125000',
          comparisonToman: '250000',
          reason: 'Persian keyboard price change',
        });
        expect(Date.parse(call.body.startsAt)).toBeGreaterThan(Date.now());
      } finally {
        await page.close();
      }
    });
    await t.test(
      'pricing: a comparison price not above the selling price is never sent',
      async () => {
        const page = await openPricingTimeline();
        try {
          await page.locator('input[name="sellingToman"]').fill('200000');
          await page.locator('input[name="comparisonToman"]').fill('150000');
          await page.locator('input[name="reason"]').fill('Invalid comparison');
          await expect(
            page.getByText('قیمت مقایسه‌ای باید از قیمت فروش جدید بیشتر باشد.', { exact: true }),
          ).toBeVisible();
          await expect(
            page.getByRole('button', { name: 'تأیید و زمان‌بندی قیمت', exact: true }),
          ).toBeDisabled();
          expect(await sent(page, 'admin.price.schedule')).toHaveLength(0);
        } finally {
          await page.close();
        }
      },
    );
    await t.test('checkout policy: Toman with Persian digits is saved as exact IRR', async () => {
      const page = await openPage('/settings/checkout');
      try {
        await page.locator('input[name="minimumToman"]').fill('۵۰۰۰۰');
        await page.getByRole('button', { name: 'ذخیره تنظیمات', exact: true }).click();
        await expect(page.getByRole('status')).toContainText('حداقل مبلغ سبد خرید ذخیره شد');
        const [call] = await sent(page, 'admin.checkout.policy.update');
        expect(call.version).toBe('7');
        expect(call.body.minimumOrderSubtotalIrr).toBe('500000');
      } finally {
        await page.close();
      }
    });
    async function draftPromotion(effectType, value) {
      const page = await openPage('/marketing/promotions/new');
      await page.locator('input[name="name"]').fill('DaroTime test');
      await page.locator('select[name="effectType"]').selectOption(effectType);
      await page.locator('input[name="value"]').fill(value);
      await page.locator('textarea[name="skuIds"]').fill('sku-1');
      await page.locator('input[name="reason"]').fill('Campaign setup');
      await page.getByRole('button', { name: 'ایجاد Draft', exact: true }).click();
      return page;
    }
    await t.test('promotions: a Persian percentage is sent as exact basis points', async () => {
      const page = await draftPromotion('percentage', '۱۲٫۵');
      try {
        await expect.poll(() => sent(page, 'admin.promotion.create')).toHaveLength(1);
        const [call] = await sent(page, 'admin.promotion.create');
        expect(call.body).toMatchObject({
          effectType: 'percentage',
          percentageBps: 1250,
          fixedAmount: null,
          skuIds: ['sku-1'],
        });
      } finally {
        await page.close();
      }
    });
    await t.test('promotions: a Persian fixed amount is sent as Latin Toman', async () => {
      const page = await draftPromotion('fixed_amount', '۵۰۰۰۰');
      try {
        await expect.poll(() => sent(page, 'admin.promotion.create')).toHaveLength(1);
        const [call] = await sent(page, 'admin.promotion.create');
        expect(call.body).toMatchObject({
          effectType: 'fixed_amount',
          percentageBps: null,
          fixedAmount: { amount: '50000', unit: 'toman' },
        });
      } finally {
        await page.close();
      }
    });
    await t.test('promotions: a percentage outside 0.01-99 is never sent', async () => {
      const page = await draftPromotion('percentage', '100');
      try {
        await expect(page.getByRole('alert')).toContainText('درصد باید بین');
        expect(await sent(page, 'admin.promotion.create')).toHaveLength(0);
      } finally {
        await page.close();
      }
    });
    async function openSkuEditor() {
      const page = await open();
      await navigate(page, 'products', 'STOCK');
      await settle(page, 'products', 'STOCK');
      await page.getByRole('button', { name: 'ثبت اصلاح موجودی', exact: true }).waitFor();
      return page;
    }
    const actionForm = (page, label) =>
      page.locator('form', { has: page.getByRole('button', { name: label, exact: true }) });
    await t.test('stock: a Persian absolute count becomes a versioned signed delta', async () => {
      const page = await openSkuEditor();
      try {
        const form = actionForm(page, 'ثبت اصلاح موجودی');
        await form.locator('[name="quantity"]').fill('۸');
        await form.locator('[name="reason"]').fill('Cycle count');
        await form.getByRole('button', { name: 'ثبت اصلاح موجودی', exact: true }).click();
        await expect.poll(() => sent(page, 'admin.inventory.adjust')).toHaveLength(1);
        const [call] = await sent(page, 'admin.inventory.adjust');
        expect(call.id).toBe('account-1');
        expect(call.version).toBe('4');
        expect(call.body).toMatchObject({ onHandDelta: '-2', reasonCode: 'manual_count' });
      } finally {
        await page.close();
      }
    });
    await t.test('sku price: a Persian base price is sent as Latin Toman', async () => {
      const page = await openSkuEditor();
      try {
        const form = actionForm(page, 'ثبت قیمت');
        await form.locator('[name="amount"]').fill('۱۲۵۰۰۰');
        await form.locator('[name="reason"]').fill('Base price');
        await form.getByRole('button', { name: 'ثبت قیمت', exact: true }).click();
        await expect.poll(() => sent(page, 'admin.price.change')).toHaveLength(1);
        const [call] = await sent(page, 'admin.price.change');
        expect(call.id).toBe('timeline-sku-1');
        expect(call.version).toBe('5');
        expect(call.body.periods[0].selling).toEqual({ amount: '125000', unit: 'toman' });
      } finally {
        await page.close();
      }
    });
    await t.test('checkout policy: a non-integer amount is never sent', async () => {
      const page = await openPage('/settings/checkout');
      try {
        for (const value of ['-5', '12.5', 'abc']) {
          await page.locator('input[name="minimumToman"]').fill(value);
          await page.getByRole('button', { name: 'ذخیره تنظیمات', exact: true }).click();
        }
        expect(await sent(page, 'admin.checkout.policy.update')).toHaveLength(0);
      } finally {
        await page.close();
      }
    });
    await t.test(
      'banner list: reorder buttons stop at the ends and the order is sent',
      async () => {
        const page = await openPage('/merchandising/banner-lists/new');
        try {
          const picker = page.getByLabel('افزودن بنر');
          for (const id of ['banner-1', 'banner-2', 'banner-3']) await picker.selectOption(id);
          const button = (name) => page.getByRole('button', { name, exact: true });
          await expect(button('انتقال «بنر اول» به بالا')).toBeDisabled();
          await expect(button('انتقال «بنر سوم» به پایین')).toBeDisabled();
          await button('انتقال «بنر اول» به پایین').click();
          await expect(button('انتقال «بنر دوم» به بالا')).toBeDisabled();
          await expect(button('انتقال «بنر اول» به بالا')).toBeEnabled();
          await button('حذف «بنر سوم»').click();
          await expect(button('انتقال «بنر اول» به پایین')).toBeDisabled();
          await page.locator('input[name="adminName"]').fill('Homepage hero');
          await button('ایجاد بنر لیست').click();
          await expect.poll(() => sent(page, 'admin.bannerList.create')).toHaveLength(1);
          const [call] = await sent(page, 'admin.bannerList.create');
          expect(call.body).toEqual({
            adminName: 'Homepage hero',
            displayName: null,
            bannerIds: ['banner-2', 'banner-1'],
          });
        } finally {
          await page.close();
        }
      },
    );
    await t.test('reviews: pending count and source filter reach the list request', async () => {
      const page = await openPage('/content/reviews');
      try {
        const lastQuery = async () => (await sent(page, 'admin.review.list')).at(-1)?.query;
        await expect(page.getByRole('button', { name: /۳ نظر در انتظار بررسی/ })).toBeVisible();
        await expect(
          page.getByRole('cell', { name: 'مشتری دارومارکت', exact: true }),
        ).toBeVisible();
        await page.getByRole('combobox', { name: /^منبع/ }).selectOption('native_customer');
        await page.getByRole('button', { name: 'اعمال فیلتر', exact: true }).click();
        await expect.poll(lastQuery).toMatchObject({ sourceKind: 'native_customer' });
        const pending = page.getByRole('button', { name: /۲ نظر در انتظار بررسی/ });
        await pending.click();
        await expect.poll(lastQuery).toEqual({
          limit: 25,
          status: 'pending',
          sourceKind: 'native_customer',
        });
      } finally {
        await page.close();
      }
    });
  } finally {
    await browser?.close();
    await server.close();
  }
});
