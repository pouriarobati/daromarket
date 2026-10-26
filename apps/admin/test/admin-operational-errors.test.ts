import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const pages = [
  'src/shipping/ShippingAdmin.tsx',
  'src/shipping/ShipmentsAdmin.tsx',
  'src/marketing/SmsManagement.tsx',
  'src/marketing/ExperimentAnalyticsPanel.tsx',
  'src/settings/CheckoutPolicyAdmin.tsx',
  'src/inventory/InventoryLedger.tsx',
  'src/operations/ReconciliationDashboard.tsx',
  'src/CheckoutFunnelDashboard.tsx',
  'src/Dashboards.tsx',
  'src/RumDashboard.tsx',
];

await test('Operational Admin pages preserve actionable API failure reasons', () => {
  for (const path of pages) {
    const source = readFileSync(path, 'utf8');
    assert.match(source, /(?:adminErrorText|describeAdminError)\(/, path);
  }
});

await test('Shipping money validation recognizes the low-level amount parser error', () => {
  const source = readFileSync('src/shipping/ShippingAdmin.tsx', 'utf8');
  assert.match(source, /reason\.message === 'invalid-money'/);
});

await test('Successful Admin mutations are not described as failures when follow-up reads fail', () => {
  const sms = readFileSync('src/marketing/SmsManagement.tsx', 'utf8');
  const reconciliation = readFileSync('src/operations/ReconciliationDashboard.tsx', 'utf8');
  assert.match(sms, /تغییرات ذخیره شد، اما دریافت تاریخچه ناموفق بود/);
  assert.match(reconciliation, /رزرو تطبیق داده شد، اما دریافت گزارش جدید ناموفق بود/);
});

await test('Checkout policy save failures retain the operator draft and expose diagnostics', () => {
  const source = readFileSync('src/settings/CheckoutPolicyAdmin.tsx', 'utf8');
  assert.match(source, /<AdminErrorNotice error=\{apiFailure\}/);
  assert.match(source, /setApiFailure\(describeAdminError\(failure\)\)/);
  assert.doesNotMatch(source, /await refresh\(\)\.catch/);
});
