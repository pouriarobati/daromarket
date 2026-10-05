const SESSION_KEY = 'daromarket.analytics.session';

export function analyticsSessionId(): string {
  const current = sessionStorage.getItem(SESSION_KEY);
  if (
    current &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(current)
  )
    return current;
  const value = crypto.randomUUID();
  sessionStorage.setItem(SESSION_KEY, value);
  return value;
}
