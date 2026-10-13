/**
 * Next route params can arrive percent-encoded. Decode exactly once before
 * the API client encodes URL path params, including Persian article slugs.
 */
export function decodeBlogSlugParam(value: string): string {
  if (!value || value.length > 2048) throw new URIError('Invalid blog slug');
  const decoded = decodeURIComponent(value).normalize('NFC');
  if (!decoded || [...decoded].length > 180 || decoded.includes('/') || decoded.includes('\\'))
    throw new URIError('Invalid blog slug');
  return decoded;
}
