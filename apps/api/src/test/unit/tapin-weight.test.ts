import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parcelWeightGrams } from '../../modules/shipping/tapin-weight.js';

await test('parcel weighs all quantities plus packaging tare', () => {
  assert.equal(
    parcelWeightGrams(
      [
        { title: 'A', count: 2, weightG: 200, discountIrr: '0', priceIrr: '100' },
        { title: 'B', count: 3, weightG: 150, discountIrr: '0', priceIrr: '100' },
      ],
      100,
    ),
    950,
  );
});
await test('invalid weights and empty parcels are rejected', () => {
  assert.throws(() => parcelWeightGrams([], 10));
  assert.throws(() =>
    parcelWeightGrams([{ title: 'A', count: 1, weightG: 0, priceIrr: '1', discountIrr: '0' }], 0),
  );
});
