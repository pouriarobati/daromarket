// Tier 2 Product Discovery browser checks using real generated CategoryPage fixtures and production CSS.
import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';
import { CategoryContent } from '../../apps/storefront/.test-build/src/CommerceDocument.js';
import { productDiscoveryCategory } from '../../apps/storefront/.test-build/test/product-discovery.fixture.js';
import { root, assertRuntime } from './process.mjs';

assertRuntime();
const output = resolve(root, 'test-results/phase-06d');
await mkdir(output, { recursive: true });
const cssDirectory = resolve(root, 'apps/storefront/.next/static');
const cssFiles = (await readdir(cssDirectory, { recursive: true })).filter((name) =>
  name.endsWith('.css'),
);
assert.ok(cssFiles.length, 'Build the Storefront first; production CSS must exist');
const css = (
  await Promise.all(cssFiles.map((name) => readFile(resolve(cssDirectory, name), 'utf8')))
).join('\n');
const appRequire = createRequire(resolve(root, 'apps/storefront/package.json'));
const { createElement } = appRequire('react');
const { renderToStaticMarkup } = appRequire('react-dom/server');
const body = renderToStaticMarkup(
  createElement(CategoryContent, {
    requestId: 'req-browser-product-discovery',
    data: productDiscoveryCategory,
  }),
);
const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><main class="ui-container shell-main">${body}</main></body></html>`;
const channel = process.argv.find((value) => value.startsWith('--channel='))?.slice(10);
if (channel && !['chrome', 'msedge'].includes(channel))
  throw new Error('Unsupported browser channel');
const browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
const validWebp = Buffer.from(
  'UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAUAmJaQAA3AA/vz0AAA=',
  'base64',
);
const validPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zzj0AAAAASUVORK5CYII=',
  'base64',
);
const routeMedia = async (route) => {
  const url = route.request().url();
  if (url.includes('/broken-')) {
    await route.abort('failed');
    return;
  }
  const webp = url.endsWith('.webp');
  await route.fulfill({
    status: 200,
    contentType: webp ? 'image/webp' : 'image/png',
    body: webp ? validWebp : validPng,
  });
};
const require = createRequire(import.meta.url);
const evidence = {
  browser: browser.version(),
  playwright: require('@playwright/test/package.json').version,
  channel: channel ?? 'pinned Chromium',
  cssFiles,
  viewports: [],
  checks: [],
};
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('https://assets.example.test/**', routeMedia);
  await page.setContent(html, { waitUntil: 'networkidle' });
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  assert.equal(await page.locator('.product-grid > li').count(), 5);
  assert.equal(await page.locator('.product-card').count(), 5);
  assert.equal(await page.locator('.product-card h2').count(), 5);
  assert.equal(await page.locator('.product-card button:not(:disabled)').count(), 0);
  assert.equal(await page.locator('.product-card button:disabled').count(), 2);
  const mainText = await page.locator('main').innerText();
  assert.match(mainText, /۱٬۲۳۵ تومان/);
  assert.doesNotMatch(mainText, /قیمت مقایسه‌ای|۱٬۵۰۰ تومان/);
  assert.doesNotMatch(mainText, /ریال|تخفیف|٪/);
  for (const text of ['موجود', 'ناموجود', 'موجودی نامشخص', 'قیمت در دسترس نیست'])
    assert.match(await page.locator('main').innerText(), new RegExp(text));
  const hrefs = await page
    .locator('.product-card__link')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  assert.deepEqual(hrefs, [
    '/available/',
    '/unavailable/',
    '/unknown/',
    '/comparison/',
    '/broken/',
  ]);
  assert.equal(
    await page.locator('.product-card__link').first().getAttribute('aria-label'),
    productDiscoveryCategory.items[0].title,
  );
  const availableState = await page.locator('a[href="/available/"] img').evaluate(async (image) => {
    await image.decode();
    return { complete: image.complete, currentSrc: image.currentSrc };
  });
  assert.equal(availableState.complete, true);
  assert.match(availableState.currentSrc, /available-(?:320|640|960|1280)\.webp$/);

  const comparisonImage = page.locator('a[href="/comparison/"] img');
  await comparisonImage.scrollIntoViewIfNeeded();
  const comparisonState = await comparisonImage.evaluate(async (image) => {
    await image.decode();
    return { complete: image.complete, currentSrc: image.currentSrc };
  });
  assert.equal(comparisonState.complete, true);
  assert.match(comparisonState.currentSrc, /comparison-(?:320|640|960|1280)\.png$/);
  assert.equal(
    await page.locator('a[href="/broken/"] img').evaluate((image) => image.naturalWidth),
    0,
  );
  const brokenGeometry = await page.locator('a[href="/broken/"] picture').boundingBox();
  assert.ok(brokenGeometry && Math.abs(brokenGeometry.width - brokenGeometry.height) < 1);
  assert.equal(
    await page.getByRole('link', { name: productDiscoveryCategory.items[4].title }).count(),
    1,
  );
  evidence.checks.push(
    'SSR facts: five cards in API order, canonical anchors, Toman selling and availability states, comparison price hidden on ProductCard, no enabled purchase action for ineligible fixture offers, explicit disabled unavailable/unknown actions, successful media decodes; broken image retains square geometry and named destination',
  );

  const dprContext = await browser.newContext({
    viewport: { width: 320, height: 800 },
    deviceScaleFactor: 2,
  });
  const dprPage = await dprContext.newPage();
  await dprPage.route('https://assets.example.test/**', routeMedia);
  await dprPage.setContent(html, { waitUntil: 'networkidle' });
  const responsiveSource = dprPage.locator('a[href="/available/"] source[type="image/webp"]');
  assert.equal(
    await responsiveSource.getAttribute('sizes'),
    '(min-width: 90rem) 16rem, (min-width: 64rem) 22vw, (min-width: 48rem) 31vw, (min-width: 21.75rem) calc(50vw - 2.5rem), calc(100vw - 2rem)',
  );
  const dprImage = dprPage.locator('a[href="/available/"] img');
  await dprImage.evaluate(async (image) => {
    await image.decode();
  });
  const selectedSource = await dprImage.evaluate((image) => image.currentSrc);
  assert.match(selectedSource, /available-640\.webp$/);

  const fallbackImage = dprPage.locator('a[href="/comparison/"] img');
  assert.equal(await dprPage.locator('a[href="/comparison/"] source').count(), 0);
  assert.equal(
    await fallbackImage.getAttribute('sizes'),
    '(min-width: 90rem) 16rem, (min-width: 64rem) 22vw, (min-width: 48rem) 31vw, (min-width: 21.75rem) calc(50vw - 2.5rem), calc(100vw - 2rem)',
  );
  assert.match(await fallbackImage.getAttribute('srcset'), /comparison-640\.png 640w/);
  await fallbackImage.evaluate(async (image) => {
    await image.decode();
  });
  const fallbackSelectedSource = await fallbackImage.evaluate((image) => image.currentSrc);
  assert.match(fallbackSelectedSource, /comparison-640\.png$/);

  evidence.dpr2 = {
    width: 320,
    deviceScaleFactor: 2,
    selectedSource,
    fallbackSelectedSource,
  };
  evidence.checks.push(
    '320px DPR=2 responsive hints select 640w candidates for both WebP picture source and non-WebP img srcset',
  );
  await dprContext.close();

  const breakpointDpr2 = [];
  for (const { width, expectedWidth } of [
    { width: 321, expectedWidth: 640 },
    { width: 335, expectedWidth: 640 },
    { width: 336, expectedWidth: 640 },
    { width: 344, expectedWidth: 640 },
    { width: 351, expectedWidth: 320 },
    { width: 390, expectedWidth: 320 },
    { width: 416, expectedWidth: 640 },
    { width: 768, expectedWidth: 640 },
    { width: 1024, expectedWidth: 640 },
  ]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      deviceScaleFactor: 2,
    });
    const breakpointPage = await context.newPage();
    await breakpointPage.route('https://assets.example.test/**', routeMedia);
    await breakpointPage.setContent(html, { waitUntil: 'networkidle' });

    const expectedCompactColumns = width < 348 ? 1 : width < 768 ? 2 : 3;
    assert.equal(
      await breakpointPage
        .locator('.product-grid')
        .evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length),
      expectedCompactColumns,
      `Product grid columns at ${width}px`,
    );

    const webpImage = breakpointPage.locator('a[href="/available/"] img');
    await webpImage.evaluate(async (image) => image.decode());
    const webpSelectedSource = await webpImage.evaluate((image) => image.currentSrc);
    assert.match(
      webpSelectedSource,
      new RegExp(`available-${expectedWidth}\\.webp$`),
      `WebP candidate at ${width}px`,
    );

    const pngImage = breakpointPage.locator('a[href="/comparison/"] img');
    await pngImage.evaluate(async (image) => image.decode());
    const pngSelectedSource = await pngImage.evaluate((image) => image.currentSrc);
    assert.match(
      pngSelectedSource,
      new RegExp(`comparison-${expectedWidth}\\.png$`),
      `PNG candidate at ${width}px`,
    );

    breakpointDpr2.push({ width, expectedWidth, webpSelectedSource, pngSelectedSource });
    await context.close();
  }
  evidence.breakpointDpr2 = breakpointDpr2;
  evidence.checks.push(
    '321/335/336/344px DPR=2 remain one-column and select 640w; 351/390px DPR=2 compact two-column cards select 320w; 416/768/1024px select 640w as rendered width × DPR exceeds the 320w candidate. The sizes hint changes at the actual 21.75rem two-column threshold.',
  );

  const wideContext = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
  });
  const widePage = await wideContext.newPage();
  await widePage.route('https://assets.example.test/**', routeMedia);
  await widePage.setContent(html, { waitUntil: 'networkidle' });
  const wideWebpImage = widePage.locator('a[href="/available/"] img');
  await wideWebpImage.evaluate(async (image) => image.decode());
  const wideWebpSelectedSource = await wideWebpImage.evaluate((image) => image.currentSrc);
  assert.match(wideWebpSelectedSource, /available-640\.webp$/);
  const wideFallbackImage = widePage.locator('a[href="/comparison/"] img');
  await wideFallbackImage.evaluate(async (image) => image.decode());
  const wideFallbackSelectedSource = await wideFallbackImage.evaluate((image) => image.currentSrc);
  assert.match(wideFallbackSelectedSource, /comparison-640\.png$/);
  evidence.wideDpr2 = {
    width: 1920,
    deviceScaleFactor: 2,
    wideWebpSelectedSource,
    wideFallbackSelectedSource,
  };
  evidence.checks.push(
    '1920px DPR=2 wide-screen size cap keeps both WebP and non-WebP image selection on 640w candidates',
  );
  await wideContext.close();

  const expectedColumns = (width) => (width < 348 ? 1 : width < 768 ? 2 : width < 1440 ? 3 : 4);
  for (const [width, height] of [
    [320, 800],
    [375, 812],
    [390, 844],
    [430, 932],
    [767, 900],
    [768, 1024],
    [1023, 900],
    [1024, 900],
    [1279, 900],
    [1280, 900],
    [1439, 900],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await page.setContent(html, { waitUntil: 'networkidle' });
    const geometry = await page.evaluate(() => {
      const grid = document.querySelector('.product-grid');
      const cards = [...document.querySelectorAll('.product-card')];
      const links = [...document.querySelectorAll('.product-card__link')];
      const pictures = [
        ...document.querySelectorAll('.product-card__picture, .product-card__image-placeholder'),
      ];
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
        cardWidths: cards.map((card) => card.getBoundingClientRect().width),
        linkHeights: links.map((link) => link.getBoundingClientRect().height),
        squareDelta: pictures.map((picture) => {
          const rect = picture.getBoundingClientRect();
          return Math.abs(rect.width - rect.height);
        }),
      };
    });
    assert.equal(geometry.overflow, false, `overflow ${width}px`);
    assert.equal(geometry.columns, expectedColumns(width), `columns ${width}px`);
    assert.ok(geometry.cardWidths.every((value) => value > 0));
    assert.ok(
      geometry.linkHeights.every((value) => value >= 44),
      `target ${width}px`,
    );
    assert.ok(
      geometry.squareDelta.every((value) => value < 1),
      `image ratio ${width}px`,
    );
    evidence.viewports.push({ width, height, ...geometry });
    if ([320, 375, 430, 768, 1280, 1440, 1920].includes(width))
      await page.screenshot({ path: resolve(output, `product-grid-${width}.png`), fullPage: true });
  }
  evidence.checks.push(
    'Thirteen category-PLP viewports including 320/375/430/768/1280/1440/1920 and breakpoint edges: 1/2/3/4-column PLP contract with desktop filter workspace, no horizontal overflow, 44px destinations and stable square media geometry',
  );

  await page.setViewportSize({ width: 320, height: 800 });
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.addStyleTag({
    content:
      'html { font-size:200%; } body { line-height:1.5; } * { letter-spacing:.12em !important; word-spacing:.16em !important; }',
  });
  const textZoomGeometry = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > innerWidth,
    offenders: [...document.querySelectorAll('body *')]
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName,
          className: typeof element.className === 'string' ? element.className : '',
          parentClassName:
            typeof element.parentElement?.className === 'string'
              ? element.parentElement.className
              : '',
          parentText: element.parentElement?.textContent?.trim().slice(0, 80) ?? '',
          availability:
            element.closest('.product-card')?.getAttribute('data-availability-state') ?? '',
          width: rect.width,
          left: rect.left,
          right: rect.right,
        };
      })
      .filter((item) => item.left < -0.5 || item.right > innerWidth + 0.5)
      .slice(0, 12),
  }));
  assert.equal(
    textZoomGeometry.overflow,
    false,
    `200% text overflow offenders: ${JSON.stringify(textZoomGeometry.offenders)}`,
  );
  assert.equal(
    await page
      .locator('.product-grid')
      .evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length),
    1,
  );
  const largeAmount = page
    .locator('.product-card')
    .filter({ has: page.locator('a[href="/broken/"]') })
    .locator('.product-card__price bdi');
  const largeAmountGeometry = await largeAmount.evaluate((element) => {
    const price = element.closest('.product-card__price');
    return {
      overflowWrap: getComputedStyle(element).overflowWrap,
      lineBoxes: element.getClientRects().length,
      width: element.getBoundingClientRect().width,
      priceWidth: price.getBoundingClientRect().width,
    };
  });
  assert.equal(largeAmountGeometry.overflowWrap, 'anywhere');
  assert.ok(largeAmountGeometry.lineBoxes > 1, 'large valid money must wrap at 320px / 200% text');
  assert.ok(largeAmountGeometry.width <= largeAmountGeometry.priceWidth + 1);
  await page.screenshot({ path: resolve(output, 'product-grid-320-text-200.png'), fullPage: true });
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'none' });
  await page.keyboard.press('Tab');
  const focused = page.locator(':focus');
  assert.match(await focused.getAttribute('href'), /^\//);
  assert.equal(
    await focused.evaluate((element) => getComputedStyle(element).outlineStyle),
    'solid',
  );
  assert.equal(await focused.evaluate((element) => getComputedStyle(element).outlineWidth), '3px');
  assert.equal(await focused.evaluate((element) => getComputedStyle(element).outlineOffset), '2px');
  assert.notEqual(await focused.evaluate((element) => getComputedStyle(element).boxShadow), 'none');
  const focusedTransitionDurations = await focused.evaluate(
    (element) => getComputedStyle(element).transitionDuration,
  );
  assert.ok(
    focusedTransitionDurations.split(',').every((value) => value.trim() === '0s'),
    `Reduced-motion focused transition duration: ${focusedTransitionDurations}`,
  );
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });
  assert.equal(
    await focused.evaluate((element) => getComputedStyle(element).outlineStyle),
    'solid',
  );
  assert.ok(
    Number.parseFloat(
      await focused.evaluate((element) => getComputedStyle(element).outlineWidth),
    ) >= 2,
  );
  evidence.accessibilityTree = await page.locator('main').ariaSnapshot();
  evidence.checks.push(
    '320px plus 200% text/increased spacing reflows to one column; canonical 3px/2px focus ring is visible in normal and forced colors; no motion dependency; accessibility tree captured',
  );
  await page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'none' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.setContent(html, { waitUntil: 'networkidle' });
  const contrastRatios = await page
    .locator(
      '.product-card__title, .product-card__brand, .product-card__comparison, .product-card__price, .product-card__availability, .product-card__restriction, .product-card__image-placeholder',
    )
    .evaluateAll((elements) => {
      const luminance = (color) => {
        const values = color
          .match(/[\d.]+/g)
          .slice(0, 3)
          .map(Number)
          .map((n) => {
            const value = n / 255;
            return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
          });
        return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
      };
      return elements.map((element) => {
        let ancestor = element;
        let background = 'rgba(0, 0, 0, 0)';
        while (ancestor && background === 'rgba(0, 0, 0, 0)') {
          background = getComputedStyle(ancestor).backgroundColor;
          ancestor = ancestor.parentElement;
        }
        const pair = [luminance(getComputedStyle(element).color), luminance(background)].sort(
          (a, b) => b - a,
        );
        return {
          selector:
            element.className && typeof element.className === 'string'
              ? '.' + element.className.trim().split(/\s+/).join('.')
              : element.tagName,
          text: element.textContent?.trim().slice(0, 80) ?? '',
          foreground: getComputedStyle(element).color,
          background,
          ratio: (pair[0] + 0.05) / (pair[1] + 0.05),
        };
      });
    });
  assert.ok(
    contrastRatios.every((item) => item.ratio >= 4.5),
    `ProductCard contrast failures: ${JSON.stringify(
      contrastRatios.filter((item) => item.ratio < 4.5),
    )}`,
  );
  evidence.minimumTextContrast = Math.min(...contrastRatios.map((item) => item.ratio));
  evidence.checks.push('Rendered ProductCard text contrast meets 4.5:1');

  const noJs = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const plain = await noJs.newPage();
  await plain.route('https://assets.example.test/**', routeMedia);
  await plain.setContent(html, { waitUntil: 'domcontentloaded' });
  assert.equal(await plain.locator('.product-card__link').count(), 5);
  assert.equal(
    await plain
      .getByRole('link', { name: productDiscoveryCategory.items[0].title })
      .getAttribute('href'),
    '/available/',
  );
  assert.match(await plain.locator('main').innerText(), /۱٬۲۳۵ تومان/);
  await noJs.close();
  evidence.checks.push(
    'Important Product facts and canonical anchors remain present with JavaScript disabled',
  );

  assert.deepEqual(errors, []);
  await writeFile(resolve(output, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log(
    `PASS: Product Discovery browser checks, ${evidence.viewports.length} viewports; ${evidence.channel} ${evidence.browser}; minimum text contrast ${evidence.minimumTextContrast.toFixed(2)}:1`,
  );
  console.log(
    'Evidence: test-results/phase-06d (screenshots are review candidates, not approved baselines).',
  );
} finally {
  await browser.close();
}
