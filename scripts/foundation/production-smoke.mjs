import { pathToFileURL } from 'node:url';
const TIMEOUT_MS = 10000;
function origin(env, key) {
  const raw = env[key];
  if (!raw) throw new Error('Missing ' + key);
  const url = new URL(raw);
  if (
    url.origin !== raw ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error('Invalid production origin: ' + key);
  return url.origin;
}
export function productionTargets(env = process.env) {
  if (env.DARO_PRODUCTION_CONFIRM !== 'production')
    throw new Error('DARO_PRODUCTION_CONFIRM=production required');
  const publicOrigin = origin(env, 'DARO_PRODUCTION_PUBLIC_ORIGIN');
  const apiOrigin = origin(env, 'DARO_PRODUCTION_API_ORIGIN');
  const adminOrigin = origin(env, 'DARO_PRODUCTION_ADMIN_ORIGIN');
  if (new Set([publicOrigin, apiOrigin, adminOrigin]).size !== 3)
    throw new Error('Production origins must be distinct');
  return { publicOrigin, apiOrigin, adminOrigin };
}
async function get(url, env, redirect = 'follow', fetchImpl = fetch) {
  const headers = {};
  if (env.DARO_PRODUCTION_SMOKE_AUTHORIZATION)
    headers.authorization = env.DARO_PRODUCTION_SMOKE_AUTHORIZATION;
  return fetchImpl(url, {
    method: 'GET',
    headers,
    redirect,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}
function status(response, expected, label) {
  if (response.status !== expected) throw new Error(label + ' returned ' + response.status);
}
function security(response, label) {
  for (const [name, value] of [
    ['x-content-type-options', 'nosniff'],
    ['x-frame-options', 'DENY'],
    ['referrer-policy', 'no-referrer'],
  ])
    if (response.headers.get(name) !== value) throw new Error(label + ' missing ' + name);
  if (!(response.headers.get('strict-transport-security') ?? '').includes('max-age='))
    throw new Error(label + ' missing strict-transport-security');
  if (!(response.headers.get('content-security-policy') ?? '').includes("frame-ancestors 'none'"))
    throw new Error(label + ' missing content-security-policy');
}
export async function runProductionSmoke(env = process.env, fetchImpl = fetch) {
  const { publicOrigin, apiOrigin, adminOrigin } = productionTargets(env);
  for (const path of ['/api/v1/health/live', '/api/v1/health/ready']) {
    const response = await get(apiOrigin + path, env, 'follow', fetchImpl);
    status(response, 200, path);
    security(response, path);
    if ((await response.json())?.status !== 'ok') throw new Error(path + ' body mismatch');
  }
  const home = await get(publicOrigin + '/', env, 'follow', fetchImpl);
  status(home, 200, 'Storefront');
  security(home, 'Storefront');
  if (/noindex/i.test(home.headers.get('x-robots-tag') ?? ''))
    throw new Error('Production Storefront must not be noindex');
  status(await get(publicOrigin + '/robots.txt', env, 'follow', fetchImpl), 200, 'robots.txt');
  status(await get(publicOrigin + '/sitemap.xml', env, 'follow', fetchImpl), 200, 'sitemap.xml');
  const admin = await get(adminOrigin + '/', env, 'follow', fetchImpl);
  status(admin, 200, 'Admin');
  security(admin, 'Admin');
  if (!/noindex/i.test(admin.headers.get('x-robots-tag') ?? ''))
    throw new Error('Production Admin must be noindex');
  console.log(
    'PASS: production health, security headers, indexability boundary and SEO endpoints.',
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await runProductionSmoke().catch((error) => {
    process.stderr.write(
      (error instanceof Error ? error.message : 'Production smoke failed') + '\n',
    );
    process.exitCode = 1;
  });
