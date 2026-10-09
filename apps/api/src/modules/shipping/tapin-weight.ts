import type { TapinProduct } from './tapin.js';

/** A single parcel weight: sum of item weight times quantity, plus packaging tare. */
export function parcelWeightGrams(
  products: readonly TapinProduct[],
  packagingWeightG: number,
): number {
  if (!Number.isSafeInteger(packagingWeightG) || packagingWeightG < 0 || products.length === 0)
    throw new Error('Invalid parcel packaging or empty products');
  let total = packagingWeightG;
  for (const product of products) {
    if (
      !Number.isSafeInteger(product.weightG) ||
      product.weightG <= 0 ||
      !Number.isSafeInteger(product.count) ||
      product.count <= 0
    )
      throw new Error('Invalid product shipping weight or quantity');
    total += product.weightG * product.count;
    if (!Number.isSafeInteger(total) || total > 30_000_000)
      throw new Error('Parcel weight exceeds supported safety limit');
  }
  return total;
}

/** Tapin adds product weights itself; package_weight must contain tare only. */
export function providerPackagingWeightGrams(
  products: readonly TapinProduct[],
  packagingWeightG: number,
): number {
  parcelWeightGrams(products, packagingWeightG); // Retain total-weight validation.
  return packagingWeightG;
}
