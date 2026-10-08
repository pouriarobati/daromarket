import test from 'node:test';
import assert from 'node:assert/strict';
import { reorderSkipReason } from '../../modules/cart/application.js';

await test('reorder eligibility uses only current purchasability facts', () => {
  const base = {
    quantity: 2,
    productActive: true as boolean | null,
    skuStatus: 'enabled' as const,
    effectiveSaleChannel: 'online_and_in_store' as const,
    priced: true,
    availableQuantity: 5n,
  };
  assert.equal(reorderSkipReason(base), null);
  assert.equal(reorderSkipReason({ ...base, productActive: false }), 'product_unavailable');
  assert.equal(reorderSkipReason({ ...base, productActive: null }), 'product_unavailable');
  assert.equal(
    reorderSkipReason({ ...base, effectiveSaleChannel: 'in_store_only' }),
    'in_store_only',
  );
  assert.equal(reorderSkipReason({ ...base, skuStatus: 'disabled' }), 'sku_unavailable');
  assert.equal(reorderSkipReason({ ...base, priced: false }), 'unpriced');
  assert.equal(reorderSkipReason({ ...base, availableQuantity: 1n }), 'insufficient_inventory');
  assert.equal(reorderSkipReason({ ...base, quantity: 1000 }), 'quantity_limit');
});

await test('reorder requires the full historical quantity to be currently eligible', () => {
  assert.equal(
    reorderSkipReason({
      quantity: 3,
      productActive: true,
      skuStatus: 'enabled',
      effectiveSaleChannel: 'online_and_in_store',
      priced: true,
      availableQuantity: 2n,
    }),
    'insufficient_inventory',
  );
});
