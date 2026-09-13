import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { root, assertRuntime } from './process.mjs';
import { launchApplications, waitReady } from './applications.mjs';
assertRuntime();
const services = await launchApplications();
let browser;
try {
  for (const url of [
    'http://127.0.0.1:3100/api/v1/health/ready',
    'http://127.0.0.1:3101/health/ready',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:4173',
  ])
    await waitReady(url, services.children);
  const html = await (await fetch('http://127.0.0.1:3000')).text();
  assert.match(html, /<main>.*Daromarket foundation/);
  assert.match(html, /Service available/);
  assert.match(html, /noindex/);
  // The default is Playwright's pinned Chromium. An installed browser is never silently substituted.
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://127.0.0.1:3000');
  await page.getByRole('heading', { name: 'Daromarket foundation' }).waitFor();
  await page.getByText('Service available', { exact: true }).waitFor();
  await page.goto('http://127.0.0.1:4173');
  await page.getByRole('heading', { name: 'Daromarket Admin' }).waitFor();
  await page.getByText('Service available', { exact: true }).waitFor();
  await page.goto('http://127.0.0.1:4173/missing');
  await page.getByText('Page not found', { exact: true }).waitFor();
  await mkdir(resolve(root, 'test-results'), { recursive: true });
  await page.screenshot({ path: resolve(root, 'test-results/admin-routing.png') });
  assert.deepEqual(errors, []);
  console.log(
    'PASS production SSR, Admin routing, API + worker readiness, Chromium ' + browser.version(),
  );
} finally {
  await browser?.close();
  await services.close();
}
