import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parcelWeightGrams, tapinPackageTareGrams } from '../../modules/shipping/tapin-weight.js';

const products = [
  { title: 'A', count: 2, weightG: 200, discountIrr: '0', priceIrr: '100' },
  { title: 'B', count: 3, weightG: 150, discountIrr: '0', priceIrr: '100' },
];

await test('parcel weighs all quantities plus packaging tare', () => {
  assert.equal(parcelWeightGrams(products, 100), 950);
});

await test('Tapin receives only package tare and never product weight twice', () => {
  assert.equal(tapinPackageTareGrams(products, 100), 100);
  assert.equal(tapinPackageTareGrams(products, 0), 0);
  assert.equal(parcelWeightGrams(products, 100), 950);
});

await test('invalid weights and empty parcels are rejected', () => {
  assert.throws(() => parcelWeightGrams([], 10));
  assert.throws(() => tapinPackageTareGrams([], 10));
  assert.throws(() => tapinPackageTareGrams(products, -1));
  assert.throws(() =>
    parcelWeightGrams([{ title: 'A', count: 1, weightG: 0, priceIrr: '1', discountIrr: '0' }], 0),
  );
});
