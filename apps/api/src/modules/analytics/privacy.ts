// Only bounded, non-free-text dimensions are retained. Never store search strings.
export function analyticsPath(path: string): string {
  return path.split(/[?#]/, 1)[0] || '/';
}

export function analyticsProperties(input: Record<string, string | number | boolean>) {
  const result: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(input)) {
    if (
      ['source', 'medium', 'campaign', 'campaignContent'].includes(key) &&
      typeof value === 'string' &&
      value.length <= 80 &&
      /^[\p{L}\p{N}_.-]+$/u.test(value)
    )
      result[key] = value.toLowerCase();
    if (
      key === 'referrerHost' &&
      typeof value === 'string' &&
      value.length <= 120 &&
      /^[a-z0-9.-]+$/.test(value)
    )
      result[key] = value;
    if (
      key === 'torobClid' &&
      typeof value === 'string' &&
      value.length <= 128 &&
      /^[A-Za-z0-9._~-]+$/.test(value)
    )
      result[key] = value;
    if (
      ['position', 'itemCount', 'quantity'].includes(key) &&
      typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value >= 0 &&
      value <= 100000
    )
      result[key] = value;
    if (
      ['subtotalIrr', 'totalIrr'].includes(key) &&
      typeof value === 'string' &&
      /^[0-9]{1,38}$/.test(value)
    )
      result[key] = value;
    if (
      ['skuId', 'orderId', 'rateId'].includes(key) &&
      typeof value === 'string' &&
      /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)
    )
      result[key] = value;
    if (
      key === 'step' &&
      typeof value === 'string' &&
      [
        'started',
        'details_completed',
        'shipping_selected',
        'review_ready',
        'order_created',
      ].includes(value)
    )
      result[key] = value;
  }
  return result;
}
