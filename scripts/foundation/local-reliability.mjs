import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const READ_ONLY_PATHS = new Set([
  '/',
  '/api/v1/health/live',
  '/api/v1/health/ready',
  '/api/v1/storefront/navigation',
]);
const ROOT = resolve(import.meta.dirname, '../..');
const REPORT_DIR = resolve(ROOT, '.local', 'monitoring');

function boundedInteger(value, fallback, min, max, label) {
  if (value === undefined || value === '') return fallback;
  if (!/^[0-9]+$/.test(value)) throw new Error(label + ' must be an integer');
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max)
    throw new Error(label + ' is outside the safe local bounds');
  return parsed;
}

export function localTarget(value, path = '/') {
  const base = new URL(value);
  if (
    base.protocol !== 'http:' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) ||
    base.pathname !== '/' ||
    base.search ||
    base.hash ||
    base.username ||
    base.password ||
    !READ_ONLY_PATHS.has(path)
  )
    throw new Error('Reliability probes are restricted to read-only loopback endpoints');
  return new URL(path, base);
}

export function percentile(values, percent) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((percent / 100) * sorted.length) - 1)];
}

const round = (n) => Math.round(n * 100) / 100;

export function summarize(samples, elapsedMs) {
  const times = samples.map((x) => x.durationMs);
  const errors = samples.filter((x) => !x.ok);
  return {
    count: samples.length,
    errorCount: errors.length,
    errorRatePercent: round((100 * errors.length) / Math.max(1, samples.length)),
    requestsPerSecond: round((1000 * samples.length) / Math.max(1, elapsedMs)),
    p50Ms: round(percentile(times, 50) ?? 0),
    p95Ms: round(percentile(times, 95) ?? 0),
    p99Ms: round(percentile(times, 99) ?? 0),
    maxMs: round(Math.max(0, ...times)),
    statusCounts: Object.fromEntries(
      [...new Set(samples.map((x) => x.status))]
        .sort()
        .map((code) => [code, samples.filter((x) => x.status === code).length]),
    ),
  };
}

export async function probe(url, timeoutMs = 3000, fetchImpl = fetch) {
  const start = performance.now();
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    await response.body?.cancel();
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      durationMs: round(performance.now() - start),
    };
  } catch {
    return { ok: false, status: 'network_error', durationMs: round(performance.now() - start) };
  }
}

export async function loadTest(url, { count = 30, concurrency = 3, timeoutMs = 3000 } = {}) {
  if (count < 1 || count > 300 || concurrency < 1 || concurrency > 8 || timeoutMs > 10000)
    throw new Error('Local load bounds exceeded');
  const samples = Array(count);
  let next = 0;
  const start = performance.now();
  await Promise.all(
    Array.from({ length: Math.min(concurrency, count) }, async () => {
      while (next < count) {
        const index = next++;
        samples[index] = await probe(url, timeoutMs);
      }
    }),
  );
  return summarize(samples, performance.now() - start);
}

export function alertTransition(previousFailures, currentOk, threshold = 2) {
  const failures = currentOk ? 0 : previousFailures + 1;
  return {
    failures,
    event:
      failures === threshold
        ? 'down'
        : currentOk && previousFailures >= threshold
          ? 'recovered'
          : null,
  };
}

async function runLoad(env) {
  const origin = env.DARO_LOAD_ORIGIN ?? 'http://127.0.0.1:3100';
  const path = env.DARO_LOAD_PATH ?? '/api/v1/health/ready';
  const url = localTarget(origin, path);
  const count = boundedInteger(env.DARO_LOAD_REQUESTS, 30, 1, 300, 'DARO_LOAD_REQUESTS');
  const concurrency = boundedInteger(env.DARO_LOAD_CONCURRENCY, 3, 1, 8, 'DARO_LOAD_CONCURRENCY');
  const timeoutMs = boundedInteger(
    env.DARO_LOAD_TIMEOUT_MS,
    3000,
    250,
    10000,
    'DARO_LOAD_TIMEOUT_MS',
  );
  const summary = await loadTest(url, { count, concurrency, timeoutMs });
  const p95Budget = env.DARO_LOAD_P95_BUDGET_MS ? Number(env.DARO_LOAD_P95_BUDGET_MS) : null;
  const errorBudget = env.DARO_LOAD_ERROR_BUDGET_PERCENT
    ? Number(env.DARO_LOAD_ERROR_BUDGET_PERCENT)
    : null;
  if ([p95Budget, errorBudget].some((x) => x !== null && (!Number.isFinite(x) || x < 0)))
    throw new Error('Invalid optional performance budget');
  const scored = p95Budget !== null && errorBudget !== null;
  const verdict = scored
    ? summary.p95Ms <= p95Budget && summary.errorRatePercent <= errorBudget
      ? 'pass'
      : 'fail'
    : 'unscored';
  const report = {
    mode: 'local-read-only',
    timestamp: new Date().toISOString(),
    target: { host: url.host, path: url.pathname },
    concurrency,
    summary,
    verdict,
    representativeOfProduction: false,
  };
  await mkdir(REPORT_DIR, { recursive: true });
  await writeFile(
    resolve(REPORT_DIR, 'http-load-latest.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (verdict === 'fail') process.exitCode = 1;
}

async function runMonitor(env) {
  const samples = boundedInteger(env.DARO_MONITOR_SAMPLES, 6, 1, 60, 'DARO_MONITOR_SAMPLES');
  const interval = boundedInteger(
    env.DARO_MONITOR_INTERVAL_MS,
    10000,
    1000,
    60000,
    'DARO_MONITOR_INTERVAL_MS',
  );
  const targets = [
    { name: 'api-ready', url: localTarget('http://127.0.0.1:3100', '/api/v1/health/ready') },
    { name: 'storefront', url: localTarget('http://127.0.0.1:3000', '/') },
    { name: 'admin', url: localTarget('http://127.0.0.1:4173', '/') },
  ];
  const failures = new Map(targets.map((t) => [t.name, 0]));
  await mkdir(REPORT_DIR, { recursive: true });
  for (let sample = 0; sample < samples; sample++) {
    const results = await Promise.all(
      targets.map(async (target) => ({ ...target, ...(await probe(target.url)) })),
    );
    for (const result of results) {
      const { failures: n, event } = alertTransition(failures.get(result.name), result.ok);
      failures.set(result.name, n);
      if (event) {
        const entry = {
          timestamp: new Date().toISOString(),
          component: result.name,
          event,
          severity: event === 'down' ? 'critical' : 'info',
          status: result.status,
          durationMs: result.durationMs,
        };
        await appendFile(resolve(REPORT_DIR, 'alerts.jsonl'), JSON.stringify(entry) + '\n');
        process.stdout.write('[ALERT] ' + JSON.stringify(entry) + '\n');
      }
    }
    process.stdout.write(
      '[monitor] ' +
        new Date().toISOString() +
        ' ' +
        results.map((r) => r.name + '=' + r.status).join(' ') +
        '\n',
    );
    if (sample + 1 < samples) await new Promise((done) => setTimeout(done, interval));
  }
}

async function main() {
  if (process.argv[2] === 'load') await runLoad(process.env);
  else if (process.argv[2] === 'monitor') await runMonitor(process.env);
  else throw new Error('Usage: node scripts/foundation/local-reliability.mjs load|monitor');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main().catch((error) => {
    process.stderr.write(
      (error instanceof Error ? error.message : 'Reliability command failed') + '\n',
    );
    process.exitCode = 1;
  });
