/** Convert an absolute physical count against the same version sent with the mutation. */
export function stockCountDelta(count: string, current: string): string {
  if (!/^\d{1,9}$/.test(count)) throw new Error('موجودی جدید باید عدد صحیح نامنفی باشد.');
  const delta = BigInt(count) - BigInt(current);
  if (delta === 0n) throw new Error('موجودی جدید با موجودی فعلی برابر است.');
  return delta.toString();
}
