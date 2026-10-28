type WeightStatus = { title: string; shippingWeightMissing: boolean };

export function missingWeightWarning(product: WeightStatus): string | null {
  return product.shippingWeightMissing ? `برای محصول «${product.title}» وزن تعریف نشده است.` : null;
}

export function missingWeightBulkWarning(products: readonly WeightStatus[]): string | null {
  const missing = products.filter((product) => product.shippingWeightMissing);
  if (!missing.length) return null;
  if (missing.length === 1) return missingWeightWarning(missing[0]!);
  return `برای ${missing.length.toLocaleString('fa-IR')} محصول وزن تعریف نشده است.`;
}
