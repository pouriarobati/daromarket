// Targeted component browser checks. No application API, commerce E2E, or public demo route.
// Run after Storefront test (fixture compilation) and build (actual production CSS).
import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';
import { UiFixture } from '../../apps/storefront/.test-build/test/ui.fixture.js';
import { root, assertRuntime } from './process.mjs';

assertRuntime();
const appRequire = createRequire(resolve(root, 'apps/storefront/package.json'));
const { createElement } = appRequire('react');
const { renderToStaticMarkup } = appRequire('react-dom/server');
const output = resolve(root, 'test-results/phase-06b');
await mkdir(output, { recursive: true });
const cssDirectory = resolve(root, 'apps/storefront/.next/static');
const cssFiles = (await readdir(cssDirectory, { recursive: true })).filter((name) =>
  name.endsWith('.css'),
);
assert.ok(cssFiles.length, 'Build the Storefront first; production CSS must exist');
const css = (
  await Promise.all(cssFiles.map((name) => readFile(resolve(cssDirectory, name), 'utf8')))
).join('\n');
const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>UI foundation test</title><style>${css}</style></head><body>${renderToStaticMarkup(createElement(UiFixture))}</body></html>`;
const channel = process.argv.find((value) => value.startsWith('--channel='))?.slice(10);
if (channel && !['chrome', 'msedge'].includes(channel))
  throw new Error('Unsupported browser channel');
const browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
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
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.setContent(html);
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  assert.equal(await page.getByRole('button', { name: 'بستن پنجره' }).count(), 1);
  assert.equal(await page.getByLabel('نام', { exact: false }).getAttribute('id'), 'name');
  assert.equal(
    await page.getByLabel('شناسه', { exact: true }).getAttribute('aria-describedby'),
    'extra invalid-help invalid-error',
  );
  assert.equal(await page.getByRole('group', { name: 'یک گزینه' }).count(), 1);
  assert.equal(await page.getByRole('alert').count(), 1);
  assert.equal(await page.getByRole('status').count(), 2);
  assert.equal(await page.locator('.ui-skeleton').getAttribute('aria-hidden'), 'true');
  assert.equal(await page.locator('bdi.ui-code').textContent(), 'SKU-00012/AB(34)');

  // A browser click counter proves native disabled/loading controls cannot dispatch actions.
  await page.evaluate(() => {
    document.querySelectorAll('#busy, #disabled').forEach((button) => {
      button.dataset.clicks = '0';
      button.addEventListener('click', () => {
        button.dataset.clicks = String(Number(button.dataset.clicks) + 1);
      });
      button.click();
    });
  });
  assert.equal(await page.locator('#busy').getAttribute('data-clicks'), '0');
  assert.equal(await page.locator('#disabled').getAttribute('data-clicks'), '0');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').getAttribute('id'), 'primary');
  const focus = await page.locator('#primary').evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      outline: style.outlineStyle,
      width: style.outlineWidth,
      offset: style.outlineOffset,
      shadow: style.boxShadow,
    };
  });
  assert.equal(focus.outline, 'solid');
  assert.equal(focus.width, '3px');
  assert.equal(focus.offset, '2px');
  assert.notEqual(focus.shadow, 'none');
  for (const id of ['secondary', 'quiet', 'danger', 'icon', 'long', 'name']) {
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').getAttribute('id'), id);
  }
  await page.locator('#check').focus();
  await page.keyboard.press('Space');
  assert.equal(await page.locator('#check').isChecked(), true);
  await page.locator('#radio-a').focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#radio-b').isChecked(), true);
  await page.locator('#select').focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#select').inputValue(), 'b');
  await page.locator('#name').fill('نام\u200cآزمایشی');
  assert.equal(await page.locator('#name').inputValue(), 'نام\u200cآزمایشی');
  evidence.checks.push(
    'Accessible names, labels/descriptions, fieldset, status/error roles, bidi bytes, native disabled/loading, Tab order, checkbox Space, radio arrows, select arrows, ZWNJ input',
  );

  // Read rendered foreground/background colors (including actual hover/active states).
  function contrast(a, b) {
    const luminance = (color) => {
      const channels = color
        .match(/[\d.]+/g)
        .slice(0, 3)
        .map(Number)
        .map((n) => {
          const value = n / 255;
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (values[0] + 0.05) / (values[1] + 0.05);
  }
  async function colors(locator) {
    return locator.evaluate((element) => {
      const style = getComputedStyle(element);
      let ancestor = element;
      let background;
      do {
        background = getComputedStyle(ancestor).backgroundColor;
        ancestor = ancestor.parentElement;
      } while (background === 'rgba(0, 0, 0, 0)' && ancestor);
      return { foreground: style.color, background, border: style.borderTopColor };
    });
  }
  const ratios = [];
  for (const selector of [
    '#primary',
    '#secondary',
    '#quiet',
    '#danger',
    '#disabled',
    '#busy',
    '#name',
    '#invalid',
    '.ui-alert--info',
    '.ui-alert--warning',
    '.ui-alert--danger',
    '.ui-alert--success',
  ]) {
    const value = await colors(page.locator(selector));
    const ratio = contrast(value.foreground, value.background);
    assert.ok(ratio >= 4.5, `${selector} text contrast: ${ratio}`);
    ratios.push(ratio);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const id of ['primary', 'secondary', 'quiet', 'danger']) {
    await page.locator('#' + id).hover();
    let value = await colors(page.locator('#' + id));
    assert.ok(contrast(value.foreground, value.background) >= 4.5, `${id} hover contrast`);
    await page.mouse.down();
    value = await colors(page.locator('#' + id));
    assert.ok(contrast(value.foreground, value.background) >= 4.5, `${id} active contrast`);
    await page.mouse.up();
  }
  for (const id of ['name', 'invalid']) {
    const value = await colors(page.locator('#' + id));
    assert.ok(contrast(value.border, value.background) >= 3, `${id} control boundary`);
  }
  evidence.minimumRestingTextContrast = Math.min(...ratios);

  // Boundary checks use canonical CSS viewport widths, not device user agents.
  for (const [width, height] of [
    [320, 800],
    [375, 812],
    [390, 844],
    [430, 932],
    [767, 900],
    [768, 1024],
    [844, 390],
    [1023, 900],
    [1024, 900],
    [1279, 900],
    [1280, 900],
    [1439, 900],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    const geometry = await page.evaluate(() => {
      const container = document.querySelector('main');
      const style = getComputedStyle(container);
      const grid = getComputedStyle(document.querySelector('[data-testid="grid"]'));
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        containerWidth: container.getBoundingClientRect().width,
        gutter: Number.parseFloat(style.paddingInlineStart),
        columns: grid.gridTemplateColumns.split(' ').length,
        font: getComputedStyle(document.querySelector('h1')).fontSize,
        targets: [...document.querySelectorAll('.ui-button, .ui-input, .ui-choice')].map(
          (element) => {
            const rect = element.getBoundingClientRect();
            return { width: rect.width, height: rect.height };
          },
        ),
      };
    });
    assert.equal(geometry.overflow, false, `Overflow at ${width}px`);
    assert.equal(geometry.containerWidth, Math.min(width, 1440));
    assert.equal(geometry.gutter, width < 768 ? 16 : width < 1024 ? 24 : 32);
    assert.equal(
      geometry.columns,
      width < 336 ? 1 : width < 768 ? 2 : width < 1024 ? 3 : width < 1440 ? 4 : 5,
    );
    assert.equal(geometry.font, width < 1024 ? '28px' : '32px');
    assert.ok(
      geometry.targets.every((target) => target.width >= 44 && target.height >= 44),
      `Target at ${width}px`,
    );
    evidence.viewports.push({ width, height, ...geometry, targets: geometry.targets.length });
    if ([320, 375, 430, 768, 1280, 1440, 1920].includes(width)) {
      await page.screenshot({ path: resolve(output, `foundations-${width}.png`), fullPage: true });
    }
  }
  evidence.checks.push(
    'Production CSS visual/AX matrix rendered at 14 viewports including 320/375/430/768/1280/1440/1920 and both sides of breakpoints; validates gutters/90rem max width/grid/type, 44px targets, text/control contrast, hover and active states',
  );

  await page.setViewportSize({ width: 320, height: 800 });
  await page.addStyleTag({
    content:
      'html { font-size: 200%; } p, label, button { line-height: 1.5; letter-spacing: .12em; word-spacing: .16em; } p { margin-block-end: 2em; }',
  });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    '200% text/spacing reflow',
  );
  await page.screenshot({ path: resolve(output, 'foundations-320-text-200.png'), fullPage: true });
  const reducedTransitionDurations = await page
    .locator('#primary')
    .evaluate((element) => getComputedStyle(element).transitionDuration);
  assert.ok(
    reducedTransitionDurations.split(',').every((value) => value.trim() === '0s'),
    `Reduced-motion transition duration: ${reducedTransitionDurations}`,
  );
  assert.equal(
    await page
      .locator('.ui-skeleton')
      .evaluate((element) => getComputedStyle(element).animationName),
    'none',
  );
  await page.emulateMedia({ forcedColors: 'active' });
  await page.locator('#primary').focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  assert.equal(
    await page.locator('#primary').evaluate((element) => getComputedStyle(element).outlineStyle),
    'solid',
  );
  assert.equal(
    await page.locator('#primary').evaluate((element) => getComputedStyle(element).outlineWidth),
    '3px',
  );
  evidence.checks.push(
    '320 CSS px plus 200% text/spacing reflow, reduced-motion zero-duration/static skeleton, forced-colors focus outline',
  );
  assert.deepEqual(pageErrors, []);
  evidence.accessibilityTree = await page.locator('main').ariaSnapshot();
  await writeFile(resolve(output, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log(
    `PASS: UI browser checks, ${evidence.viewports.length} viewports; ${evidence.channel} ${evidence.browser}; minimum resting text contrast ${evidence.minimumRestingTextContrast.toFixed(2)}:1`,
  );
  console.log(
    'Evidence: test-results/phase-06b (screenshots are review candidates, not approved baselines).',
  );
} finally {
  await browser.close();
}
