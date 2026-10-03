import assert from 'node:assert/strict';
import test from 'node:test';
import type { components } from '@daromarket/api-client';
import { skuQuantity, totalCartQuantity } from '../src/cart/state.ts';

type Cart = components['schemas']['CartView'];

function cart(lines: Array<{ skuId: string; quantity: number }>): Cart {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    version: '1',
    state: 'active',
    items: lines.map((line, index) => ({
      id: `00000000-0000-4000-8000-${String(index + 10).padStart(12, '0')}`,
      skuId: line.skuId,
      productId: `00000000-0000-4000-8000-${String(index + 100).padStart(12, '0')}`,
      title: 'محصول',
      skuCode: 'SKU-' + index,
      quantity: line.quantity,
      unitSellingIrr: '1000',
      lineSubtotalIrr: String(line.quantity * 1000),
      availableQuantity: '999',
      issue: null,
    })),
    subtotalIrr: '0',
    quoteFingerprint: 'fixture',
    issues: [],
    evaluatedAt: '2026-10-03T00:00:00.000Z',
  };
}

await test('cart quantity helpers use unit quantities, not distinct line count', () => {
  const value = cart([
    { skuId: '00000000-0000-4000-8000-000000000201', quantity: 2 },
    { skuId: '00000000-0000-4000-8000-000000000202', quantity: 4 },
  ]);

  assert.equal(totalCartQuantity(value), 6);
  assert.equal(skuQuantity(value, '00000000-0000-4000-8000-000000000201'), 2);
  assert.equal(skuQuantity(value, '00000000-0000-4000-8000-000000000999'), 0);
  assert.equal(totalCartQuantity(null), 0);
});
