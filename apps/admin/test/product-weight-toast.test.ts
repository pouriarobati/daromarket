import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { missingWeightWarning, missingWeightBulkWarning } from '../src/catalog/weightWarning.js';

await test('weight warning is only shown for products with incomplete SKU weight', () => {
  const missing = { title: 'ویتامین ث', shippingWeightMissing: true };
  const verified = { title: 'ویتامین ب', shippingWeightMissing: false };
  assert.equal(missingWeightWarning(missing), 'برای محصول «ویتامین ث» وزن تعریف نشده است.');
  assert.equal(missingWeightWarning(verified), null);
  assert.equal(missingWeightBulkWarning([verified]), null);
  assert.equal(missingWeightBulkWarning([missing, verified]), missingWeightWarning(missing));
  assert.equal(
    missingWeightBulkWarning([missing, missing, verified]),
    'برای ۲ محصول وزن تعریف نشده است.',
  );
});

await test('catalog toggles show a nonblocking warning only after a successful status update', () => {
  const source = readFileSync('src/CommerceApp.tsx', 'utf8');
  const toast = readFileSync('src/catalog/AdminWeightWarningToast.tsx', 'utf8');
  const css = readFileSync('src/catalog/AdminWeightWarningToast.css', 'utf8');
  assert.match(
    source,
    /\.then\(\(updated\) => \{[\s\S]*?showWeightToast\(missingWeightWarning\(updated\)\)/,
  );
  assert.match(source, /bulkAction === 'activate' \|\| bulkAction === 'deactivate'/);
  assert.match(source, /showWeightToast\(missingWeightBulkWarning\(result.items\)\)/);
  assert.match(source, /if \(activeChanged\) \{[\s\S]*?missingWeightWarning\(updated\)/);
  assert.match(toast, /role="status"/);
  assert.match(toast, /aria-label="بستن هشدار وزن"/);
  assert.match(css, /position:\s*fixed/);
});
