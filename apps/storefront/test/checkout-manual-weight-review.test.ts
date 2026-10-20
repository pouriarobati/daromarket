import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

await test('manual shipping does not misrepresent unknown carrier charges as free', () => {
  const checkout = readFileSync('src/cart/CheckoutSummary.tsx', 'utf8');
  assert.match(checkout, /manual_weight_review/);
  assert.match(checkout, /هزینه ارسال: پس از هماهنگی، جدا از مبلغ سفارش/);
  assert.match(checkout, /بعداً با هماهنگی/);
  assert.match(checkout, /هزینه ارسال هنوز تعیین نشده/);
});
