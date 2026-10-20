// Public media derivatives are proxied by the Admin server under /api/v1/media.
// Keep image requests same-origin so the Admin's restrictive CSP continues to apply.
const mediaPath = /^\/api\/v1\/media\/[0-9a-f-]{36}\/[1-9][0-9]{0,18}\/[a-zA-Z0-9-]+$/;

export function adminMediaUrl(url: string): string {
  try {
    const parsed = new URL(url, 'http://localhost');
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      !parsed.username &&
      !parsed.password &&
      !parsed.search &&
      !parsed.hash &&
      mediaPath.test(parsed.pathname)
    ) {
      return parsed.pathname;
    }
  } catch {
    // Preserve other URLs, such as local blob: previews, unchanged.
  }
  return url;
}
