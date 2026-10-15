import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

await test('admin sidebar uses exactly the approved logo art, not the legacy D letter', () => {
  const shell = readFileSync('src/AdminShell.tsx', 'utf8');
  const css = readFileSync('src/styles/50-modern-theme.css', 'utf8');
  const file = readFileSync('public/brand/approved-horizontal.webp');
  assert.match(shell, /src="\/brand\/approved-horizontal\.webp"/);
  assert.match(shell, /alt="دارومارکت"/);
  assert.doesNotMatch(shell, /admin-brand__mark/);
  assert.match(css, /\.admin-brand__approved-logo/);
  assert.equal(file.toString('ascii', 0, 4), 'RIFF');
  assert.equal(file.toString('ascii', 8, 12), 'WEBP');
});

await test('admin favicon references the identical transparent approved mark as Storefront', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.match(html, /href="\/favicon\.png"/);
  assert.match(html, /href="\/favicon\.ico"/);
  const png = readFileSync('public/favicon.png');
  const storefrontPng = readFileSync('../storefront/app/icon.png');
  assert.deepEqual(png, storefrontPng);
  assert.equal(png.readUInt32BE(16), 256);
  assert.equal(png.readUInt32BE(20), 256);
  assert.equal(png.readUInt8(25), 6, 'favicon PNG must support alpha transparency');
  const ico = readFileSync('public/favicon.ico');
  const storefrontIco = readFileSync('../storefront/app/favicon.ico');
  assert.deepEqual(ico, storefrontIco);
  assert.equal(ico.readUInt16LE(2), 1);
});
