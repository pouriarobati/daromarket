import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

await test('shipping operations default to provider status controls and hide technical editing', () => {
  const source = readFileSync('src/shipping/ShippingAdmin.tsx', 'utf8');
  assert.match(source, /useState\(false\)/);
  assert.match(source, /const \[showAdvanced, setShowAdvanced\]/);
  assert.match(source, /role="switch"/);
  assert.match(source, /api\.call\('admin\.shipping\.provider-service\.status'/);
  assert.match(source, /aria-checked=\{active\}/);
  assert.match(source, /\{canWrite && showAdvanced && \(\s*<form/s);
  assert.match(source, /aria-expanded=\{showAdvanced\}/);
  assert.match(source, /'تنظیمات فنی پیشرفته'/);
  assert.match(source, /\{showAdvanced \? \(\s*<button/s);
  assert.match(source, /setEditing\(rule\)/);
  assert.match(source, /configuredRuleCount/);
});

await test('service status is separate from provider pricing and internal route configuration', () => {
  const source = readFileSync('src/shipping/ShippingAdmin.tsx', 'utf8');
  const backend = readFileSync('../api/src/modules/shipping/application.ts', 'utf8');
  assert.match(source, /قیمت به‌صورت لحظه‌ای از Tapin استعلام می‌شود/);
  assert.match(source, /فعال‌سازی به‌تنهایی آن را به Checkout اضافه نمی‌کند/);
  assert.match(source, /admin\.shipping\.rule\.upsert/);
  assert.match(backend, /from shipping_rate r join shipping_zone z/);
  assert.match(backend, /export async function listProviderServices/);
  assert.match(backend, /export async function updateProviderServiceStatus/);
});
