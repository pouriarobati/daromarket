export function loadStorefrontConfig(env: NodeJS.ProcessEnv = process.env) {
  const environment =
    env['DARO_ENV'] ?? (env['NODE_ENV'] === 'production' ? 'production' : 'development');
  if (!['development', 'test', 'production'].includes(environment))
    throw new Error('Invalid DARO_ENV');
  const origin =
    env['DARO_API_ORIGIN'] ?? (environment === 'production' ? undefined : 'http://127.0.0.1:3100');
  if (!origin) throw new Error('DARO_API_ORIGIN is required');
  const url = new URL(origin);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error('Invalid DARO_API_ORIGIN');
  return Object.freeze({ environment, apiOrigin: url.origin });
}
