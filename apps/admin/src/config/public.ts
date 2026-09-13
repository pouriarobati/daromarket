export function readPublicConfig(values: { apiOrigin?: string | undefined }, pageOrigin: string) {
  const url = new URL(values.apiOrigin || pageOrigin);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error('Invalid public API origin');
  return Object.freeze({ apiOrigin: url.origin });
}
