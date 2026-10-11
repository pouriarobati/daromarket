/**
 * Next route params can arrive already percent-encoded, especially on Windows
 * production builds. Decode exactly once before passing a slug to the API
 * client (which performs its own encodeURIComponent on path parameters).
 */
export function decodeBlogSlugParam(value: string): string {
  if (!value || value.length > 2048) throw new URIError('Invalid blog slug');
  const decoded = decodeURIComponent(value).normalize('NFC');
  if (!decoded || [...decoded].length > 180 || decoded.includes('/') || decoded.includes('\\'))
    throw new URIError('Invalid blog slug');
  return decoded;
}
