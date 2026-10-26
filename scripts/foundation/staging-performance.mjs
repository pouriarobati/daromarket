import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadTest } from './local-reliability.mjs';
import { stagingTargets } from './staging-smoke.mjs';

const REPORT_DIR = resolve(import.meta.dirname, '../..', '.local', 'monitoring');

function boundedNumber(value, fallback, min, max, name) {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value)) throw new Error(name + ' must be an integer');
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max)
    throw new Error(name + ' outside safe bounds');
  return number;
}

export function stagingLoadPlan(env) {
  if (env.DARO_STAGING_LOAD_CONFIRM !== 'READ_ONLY_STAGING')
    throw new Error('DARO_STAGING_LOAD_CONFIRM=READ_ONLY_STAGING required');
  const { publicOrigin, apiOrigin, adminOrigin } = stagingTargets(env);
  const hosts = new Set(
    (env.DARO_STAGING_LOAD_ALLOWED_HOSTS ?? '')
      .split(',')
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
  if (!hosts.size) throw new Error('Explicit staging hostname allowlist is required');
  const origins = [apiOrigin, publicOrigin, adminOrigin];
  for (const value of origins) {
    const host = new URL(value).hostname.toLowerCase();
    if (!hosts.has(host)) throw new Error('Staging hostname not in allowlist');
    if (/^(?:www\.|api\.|admin\.)?daromarket\.(?:com|ir)$/.test(host))
      throw new Error('Production Daromarket hosts are forbidden for load tests');
  }
  return {
    origins: { publicOrigin, apiOrigin, adminOrigin },
    requests: boundedNumber(env.DARO_STAGING_LOAD_REQUESTS, 30, 1, 300, 'requests'),
    concurrency: boundedNumber(env.DARO_STAGING_LOAD_CONCURRENCY, 3, 1, 8, 'concurrency'),
    timeoutMs: boundedNumber(env.DARO_STAGING_LOAD_TIMEOUT_MS, 3000, 250, 10000, 'timeout'),
    scenarios: [
      { name: 'navigation-api', url: new URL(apiOrigin + '/api/v1/storefront/navigation') },
      { name: 'storefront-home', url: new URL(publicOrigin + '/') },
      { name: 'admin-shell', url: new URL(adminOrigin + '/') },
    ],
  };
}

async function health(url, fetchImpl) {
  const response = await fetchImpl(url, {
    method: 'GET',
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
  });
  if (response.status !== 200) throw new Error('Staging readiness check failed');
  const json = await response.json();
  if (json.status !== 'ok') throw new Error('Staging readiness response invalid');
}

async function noindex(url, fetchImpl) {
  const response = await fetchImpl(url, {
    method: 'GET',
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
  });
  await response.body?.cancel();
  if (response.status !== 200 || !/\bnoindex\b/i.test(response.headers.get('x-robots-tag') ?? ''))
    throw new Error('Refusing load: staging must be reachable and explicitly noindex');
}

export async function stagingPreflight(plan, fetchImpl = fetch) {
  await health(plan.origins.apiOrigin + '/api/v1/health/ready', fetchImpl);
  await noindex(plan.origins.publicOrigin + '/', fetchImpl);
  await noindex(plan.origins.adminOrigin + '/', fetchImpl);
}

export async function runStagingPerformance(env = process.env) {
  const plan = stagingLoadPlan(env);
  await stagingPreflight(plan);
  const p95 = boundedNumber(env.DARO_STAGING_LOAD_P95_BUDGET_MS, 0, 0, 30000, 'p95 budget');
  const maxErrors = boundedNumber(
    env.DARO_STAGING_LOAD_ERROR_BUDGET_PERCENT,
    0,
    0,
    100,
    'error budget',
  );
  const scored =
    env.DARO_STAGING_LOAD_P95_BUDGET_MS !== undefined &&
    env.DARO_STAGING_LOAD_ERROR_BUDGET_PERCENT !== undefined;
  const results = [];
  for (const scenario of plan.scenarios) {
    const summary = await loadTest(scenario.url, {
      count: plan.requests,
      concurrency: plan.concurrency,
      timeoutMs: plan.timeoutMs,
    });
    results.push({
      scenario: scenario.name,
      target: { hostname: scenario.url.hostname, path: scenario.url.pathname },
      ...summary,
      verdict: !scored
        ? 'unscored'
        : summary.p95Ms <= p95 && summary.errorRatePercent <= maxErrors
          ? 'pass'
          : 'fail',
    });
  }
  const report = {
    timestamp: new Date().toISOString(),
    scope: 'staging-read-only',
    safety: 'explicit-host-allowlist-and-noindex-preflight',
    requestsPerScenario: plan.requests,
    concurrency: plan.concurrency,
    representativeOfProductionCapacity: false,
    results,
  };
  await mkdir(REPORT_DIR, { recursive: true });
  await writeFile(
    resolve(REPORT_DIR, 'staging-load-latest.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (results.some((result) => result.verdict === 'fail' || result.errorCount > 0))
    process.exitCode = 1;
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await runStagingPerformance().catch((error) => {
    process.stderr.write((error instanceof Error ? error.message : 'Staging load failed') + '\n');
    process.exitCode = 1;
  });
