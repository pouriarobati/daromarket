import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root } from './process.mjs';

const api = (path) => import(pathToFileURL(resolve(root, 'apps/api/dist', path)).href);
const [{ loadBackendConfig, assertTestDatabase }, { createDatabase }, { createLogger }, gate] =
  await Promise.all([
    api('config/environment.js'),
    api('foundation/database.js'),
    api('foundation/logging.js'),
    api('modules/analytics/rum-gate.js'),
  ]);

function requiredRelease(name) {
  const value = process.env[name]?.trim();
  if (!value || !/^[A-Za-z0-9._-]{1,64}$/.test(value))
    throw new Error(name + ' must be a valid release');
  return value;
}
function positiveInteger(name) {
  const value = process.env[name];
  if (!value || !/^[1-9][0-9]*$/.test(value)) return null;
  return Number(value);
}
function positiveNumber(name) {
  const value = process.env[name];
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}
function nonNegativeNumber(name) {
  const value = process.env[name];
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

const currentRelease = requiredRelease('DARO_RUM_GATE_RELEASE');
const baselineRelease = requiredRelease('DARO_RUM_GATE_BASELINE_RELEASE');
if (currentRelease === baselineRelease) throw new Error('RUM gate releases must differ');

const days = positiveInteger('DARO_RUM_GATE_DAYS') ?? 7;
if (![1, 7, 30].includes(days)) throw new Error('DARO_RUM_GATE_DAYS must be 1, 7 or 30');

const policy = {
  minSamples: positiveInteger('DARO_RUM_GATE_MIN_SAMPLES'),
  budgets: {
    lcp: positiveNumber('DARO_RUM_GATE_LCP_P75_MAX_MS'),
    inp: positiveNumber('DARO_RUM_GATE_INP_P75_MAX_MS'),
    cls: positiveNumber('DARO_RUM_GATE_CLS_P75_MAX'),
  },
  maxRegressionPct: {
    lcp: nonNegativeNumber('DARO_RUM_GATE_LCP_MAX_REGRESSION_PCT'),
    inp: nonNegativeNumber('DARO_RUM_GATE_INP_MAX_REGRESSION_PCT'),
    cls: nonNegativeNumber('DARO_RUM_GATE_CLS_MAX_REGRESSION_PCT'),
  },
};
const configured =
  policy.minSamples !== null &&
  Object.values(policy.budgets).every((value) => value !== null) &&
  Object.values(policy.maxRegressionPct).every((value) => value !== null);

const config = loadBackendConfig();
if (config.environment === 'test') assertTestDatabase(config.database, config.environment);
const database = createDatabase(
  config.database,
  createLogger(config, 'tooling', () => {}),
);

try {
  const releases = [currentRelease, baselineRelease];
  const result = await database.pool.query(
    `select route_class,device_class,metric,release,count(*)::int sample_count,
      percentile_cont(0.75) within group(order by value)::float8 p75
     from storefront_rum_sample
     where occurred_at>=now()-make_interval(days=>$1)
       and release=any($2::text[])
       and route_class=any($3::text[])
       and device_class=any($4::text[])
       and metric=any($5::text[])
     group by route_class,device_class,metric,release`,
    [days, releases, gate.rumGateRouteClasses, gate.rumGateDeviceClasses, gate.rumGateMetrics],
  );

  const keyed = new Map(
    result.rows.map((row) => [
      [row.route_class, row.device_class, row.metric, row.release].join(':'),
      row,
    ]),
  );
  const rows = [];
  for (const routeClass of gate.rumGateRouteClasses)
    for (const deviceClass of gate.rumGateDeviceClasses)
      for (const metric of gate.rumGateMetrics) {
        const current = keyed.get([routeClass, deviceClass, metric, currentRelease].join(':'));
        const baseline = keyed.get([routeClass, deviceClass, metric, baselineRelease].join(':'));
        rows.push({
          routeClass,
          deviceClass,
          metric,
          currentSamples: Number(current?.sample_count ?? 0),
          currentP75: current?.p75 === undefined ? null : Number(current.p75),
          baselineSamples: Number(baseline?.sample_count ?? 0),
          baselineP75: baseline?.p75 === undefined ? null : Number(baseline.p75),
        });
      }

  const evaluation = configured
    ? gate.evaluateRumReleaseGate(rows, policy)
    : rows.map((row) => ({ ...row, status: 'not_configured' }));
  const summary = {
    currentRelease,
    baselineRelease,
    windowDays: days,
    policyConfigured: configured,
    status: configured
      ? evaluation.some((row) => row.status === 'fail')
        ? 'fail'
        : evaluation.some((row) => row.status === 'insufficient_data')
          ? 'insufficient_data'
          : 'pass'
      : 'not_configured',
    evaluation,
  };
  process.stdout.write(JSON.stringify(summary, null, 2) + '\n');

  if (process.env.DARO_RUM_GATE_ENFORCE === 'true') {
    if (!configured) process.exitCode = 2;
    else if (summary.status !== 'pass') process.exitCode = 1;
  }
} finally {
  await database.close();
}
