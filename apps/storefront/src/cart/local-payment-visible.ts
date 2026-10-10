export function localPaymentVisible(
  host: string | null,
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  if (env.DARO_ENV !== 'development' || env.DARO_LOCAL_PAYMENT_SIMULATOR !== 'true') return false;
  const base = env.DARO_PUBLIC_ORIGIN;
  if (!base || !host) return false;
  try {
    const source = new URL(base);
    const request = new URL('http://' + host);
    return (
      source.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(source.hostname) &&
      request.host === source.host
    );
  } catch {
    return false;
  }
}
