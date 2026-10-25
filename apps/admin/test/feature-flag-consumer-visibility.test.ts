import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('feature flag management distinguishes configured flags from wired capabilities', () => {
  const editor = readFileSync('src/marketing/FeatureFlagsAdmin.tsx', 'utf8');
  assert.match(editor, /function consumerLabel\(key: string\)/);
  assert.match(editor, /<th>اتصال به فیچر<\/th>/);
  assert.match(editor, /مصرف‌کننده شناخته‌شده ندارد/);
  assert.match(editor, /ایجاد Flag به‌تنهایی Feature را تغییر نمی‌دهد/);
  const consumers = editor.split('const consumedKeys:')[1]?.split('};')[0] ?? '';
  assert.doesNotMatch(consumers, /'storefront\.cart\.quantity_controls':/);
  assert.match(consumers, /'ops\.kill\.storefront\.cart_quantity_controls':/);
});
