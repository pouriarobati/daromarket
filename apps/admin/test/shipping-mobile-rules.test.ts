import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

await test('shipping rules paginate at ten and expose a readable mobile card instead of a clipped table', () => {
  const source = readFileSync('src/shipping/ShippingAdmin.tsx', 'utf8');
  const css = readFileSync('src/styles/20-components.css', 'utf8');
  assert.match(source, /const rulesPerPage = 10/);
  assert.match(source, /const currentPage = Math\.min\(rulesPage, totalPages\)/);
  assert.match(source, /const visibleRules = rules\.slice/);
  assert.equal((source.match(/visibleRules\.map\(\(rule\)/g) ?? []).length, 2);
  assert.match(source, /className="shipping-rules__mobile" role="list"/);
  assert.match(source, /className="data-table-wrap shipping-rules__desktop"/);
  assert.match(source, /aria-label="صفحه‌بندی قوانین ارسال"/);
  assert.match(source, /disabled=\{currentPage === 1\}/);
  assert.match(source, /disabled=\{currentPage === totalPages\}/);
  assert.match(
    css,
    /@media \(max-width: 760px\)[\s\S]*\.shipping-rules__desktop\s*\{\s*display: none;/,
  );
  assert.match(css, /\.shipping-rules__mobile\s*\{\s*display: grid;/);
  assert.match(css, /\.shipping-rule-card__details dd[\s\S]*overflow-wrap: anywhere;/);
});

await test('missing shipping method media falls back and inactive badge is localized', () => {
  const shipping = readFileSync('src/shipping/ShippingAdmin.tsx', 'utf8');
  const shared = readFileSync('src/merchandising/AdminUi.tsx', 'utf8');
  assert.match(shipping, /function ShippingMethodIcon/);
  assert.match(shipping, /onError=\{\(\) => setFailedUrl\(url\)\}/);
  assert.match(shipping, /failedUrl !== url/);
  assert.match(shipping, /<ShippingMethodIcon media=\{rule\.methodIcon\} \/>/);
  assert.match(shared, /inactive: 'غیرفعال'/);
});
