const SESSION_KEY = 'daromarket.analytics.session';
const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let volatileSessionId: string | undefined;

export function telemetryId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
      return crypto.randomUUID();
  } catch {
    // Analytics ids are not security credentials; fall through to the non-throwing local generator.
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (symbol) => {
    const value = Math.floor(Math.random() * 16);
    const nibble = symbol === 'x' ? value : (value & 0x3) | 0x8;
    return nibble.toString(16);
  });
}

export function adoptAnalyticsSessionId(value: string): boolean {
  if (!UUID_V4.test(value)) return false;
  volatileSessionId = value;
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(SESSION_KEY, value);
  } catch {
    // The in-memory value is sufficient when browser storage is unavailable.
  }
  return true;
}

export function analyticsSessionId(): string {
  if (volatileSessionId && UUID_V4.test(volatileSessionId)) return volatileSessionId;
  try {
    if (typeof sessionStorage !== 'undefined') {
      const current = sessionStorage.getItem(SESSION_KEY);
      if (current && UUID_V4.test(current)) {
        volatileSessionId = current;
        return current;
      }
    }
  } catch {
    // Private browsing or storage policy can deny access. Telemetry must remain non-blocking.
  }

  const value = telemetryId();
  volatileSessionId = value;
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(SESSION_KEY, value);
  } catch {
    // Keep the bounded in-memory id for this document instead.
  }
  return value;
}
