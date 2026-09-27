import { pathToFileURL } from 'node:url';

const TIMEOUT_MS = 10000;

function stagingOrigin(env, key) {
  const raw = env[key];
  if (!raw) throw new Error(`Missing ${key}`);
  const url = new URL(raw);
  if (url.origin !== raw || url.username || url.password || url.search || url.hash)
    throw new Error(`Invalid ${key}`);
  const localHttp =
    env.DARO_STAGING_ALLOW_HTTP === 'true' &&
    url.protocol === 'http:' &&
    ['127.0.0.1', 'localhost'].includes(url.hostname);
  if (url.protocol !== 'https:' && !localHttp) throw new Error(`${key} must use HTTPS`);
  return url.origin;
}

export function stagingTargets(env = process.env) {
  if (env.DARO_STAGING_CONFIRM !== 'staging')
    throw new Error('DARO_STAGING_CONFIRM=staging required');
  const publicOrigin = stagingOrigin(env, 'DARO_STAGING_PUBLIC_ORIGIN');
  const apiOrigin = stagingOrigin(env, 'DARO_STAGING_API_ORIGIN');
  const adminOrigin = stagingOrigin(env, 'DARO_STAGING_ADMIN_ORIGIN');
  if (new Set([publicOrigin, apiOrigin, adminOrigin]).size !== 3)
    throw new Error('Staging origins must be distinct');
  return { publicOrigin, apiOrigin, adminOrigin };
}
async function get(url, env, redirect = 'follow', fetchImpl = fetch) {
  const headers = {};
  if (env.DARO_STAGING_SMOKE_AUTHORIZATION)
    headers.authorization = env.DARO_STAGING_SMOKE_AUTHORIZATION;
  return fetchImpl(url, {
    method: 'GET',
    headers,
    redirect,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

function requireStatus(response, status, label) {
  if (response.status !== status) throw new Error(`${label} returned ${response.status}`);
}

function requireNoindex(response, label) {
  const value = response.headers.get('x-robots-tag') ?? '';
  if (!/(?:^|[,\s])noindex(?:[,\s]|$)/i.test(value))
    throw new Error(`${label} missing X-Robots-Tag noindex`);
}

function requireType(response, prefix, label) {
  const value = response.headers.get('content-type') ?? '';
  if (!value.toLowerCase().startsWith(prefix)) throw new Error(label + ' content-type mismatch');
}
function requireSecurityHeaders(response, label) {
  const expected = [
    ['x-content-type-options', 'nosniff'],
    ['x-frame-options', 'DENY'],
    ['referrer-policy', 'no-referrer'],
  ];
  for (const [name, value] of expected)
    if (response.headers.get(name) !== value) throw new Error(label + ' missing ' + name);
  if (!(response.headers.get('permissions-policy') ?? '').includes('camera=()'))
    throw new Error(label + ' missing permissions-policy');
  if (!(response.headers.get('strict-transport-security') ?? '').includes('max-age='))
    throw new Error(label + ' missing strict-transport-security');
  if (!(response.headers.get('content-security-policy') ?? '').includes("frame-ancestors 'none'"))
    throw new Error(label + ' missing content-security-policy');
}
export async function runStagingSmoke(env = process.env, fetchImpl = fetch) {
  const { publicOrigin, apiOrigin, adminOrigin } = stagingTargets(env);

  for (const path of ['/api/v1/health/live', '/api/v1/health/ready']) {
    const response = await get(apiOrigin + path, env, 'follow', fetchImpl);
    requireStatus(response, 200, path);
    requireSecurityHeaders(response, path);
    const body = await response.json();
    if (body?.status !== 'ok') throw new Error(`${path} body mismatch`);
  }

  const home = await get(publicOrigin + '/', env, 'follow', fetchImpl);
  requireStatus(home, 200, 'Storefront');
  requireSecurityHeaders(home, 'Storefront');
  requireNoindex(home, 'Storefront');

  const robots = await get(publicOrigin + '/robots.txt', env, 'follow', fetchImpl);
  requireStatus(robots, 200, 'robots.txt');
  requireType(robots, 'text/plain', 'robots.txt');

  const sitemap = await get(publicOrigin + '/sitemap.xml', env, 'follow', fetchImpl);
  requireStatus(sitemap, 200, 'sitemap.xml');
  requireType(sitemap, 'application/xml', 'sitemap.xml');

  const alias = await get(publicOrigin + '/sitemap_index.xml', env, 'manual', fetchImpl);
  requireStatus(alias, 308, 'sitemap_index.xml');
  if (alias.headers.get('location') !== publicOrigin + '/sitemap.xml')
    throw new Error('sitemap_index.xml redirect mismatch');
  const admin = await get(adminOrigin + '/', env, 'follow', fetchImpl);
  requireStatus(admin, 200, 'Admin');
  requireSecurityHeaders(admin, 'Admin');
  requireNoindex(admin, 'Admin');

  console.log(
    'PASS: staging liveness/readiness, Storefront/Admin noindex, robots and sitemap routes.',
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await runStagingSmoke().catch((error) => {
    process.stderr.write((error instanceof Error ? error.message : 'Staging smoke failed') + '\n');
    process.exitCode = 1;
  });
