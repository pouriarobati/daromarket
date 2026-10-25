import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { root } from './process.mjs';

const api = (path) => import(pathToFileURL(resolve(root, 'apps/api/dist', path)).href);
const [
  { loadBackendConfig, readDatabaseConfig, assertTestDatabase },
  { loadSecurityConfig },
  { createDatabase },
  { createLogger },
  transaction,
  catalog,
  search,
  identity,
] = await Promise.all([
  api('config/environment.js'),
  api('config/security.js'),
  api('foundation/database.js'),
  api('foundation/logging.js'),
  api('foundation/transaction.js'),
  api('modules/catalog/reads.js'),
  api('modules/search/application.js'),
  api('modules/identity/application.js'),
]);

function positiveInteger(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  if (!/^[1-9][0-9]*$/.test(raw)) throw new Error(name + ' must be a positive integer');
  return Number(raw);
}

function optionalNonNegativeInteger(name) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return null;
  if (!/^(0|[1-9][0-9]*)$/.test(raw)) throw new Error(name + ' must be a non-negative integer');
  return Number(raw);
}

function optionalPositiveNumber(name) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) throw new Error(name + ' must be a positive number');
  return value;
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}

function round(value) {
  return value === null || value === undefined ? value : Math.round(value * 100) / 100;
}

function fingerprint(sql) {
  return createHash('sha256').update(sql).digest('hex').slice(0, 16);
}

function queryKind(sql) {
  const normalized = sql.trim().toLowerCase();
  if (normalized.startsWith('select') || normalized.startsWith('with')) return 'select';
  if (normalized.startsWith('set ')) return 'session';
  return 'other';
}

function typoVariant(value) {
  const chars = [...value];
  if (chars.length < 5) return value;
  const index = Math.max(1, Math.floor(chars.length / 2));
  chars.splice(index, 1);
  return chars.join('');
}

function planSummary(document) {
  const rootDocument = Array.isArray(document) ? document[0] : document;
  const plan = rootDocument?.Plan;
  if (!plan) return { available: false };
  const nodeTypes = new Set();
  const seqScanRelations = new Set();
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (typeof node['Node Type'] === 'string') nodeTypes.add(node['Node Type']);
    if (node['Node Type'] === 'Seq Scan' && typeof node['Relation Name'] === 'string')
      seqScanRelations.add(node['Relation Name']);
    for (const child of node.Plans ?? []) visit(child);
  };
  visit(plan);
  return {
    available: true,
    planningTimeMs: round(Number(rootDocument['Planning Time'] ?? 0)),
    executionTimeMs: round(Number(rootDocument['Execution Time'] ?? 0)),
    rootNode: plan['Node Type'] ?? null,
    planRows: Number(plan['Plan Rows'] ?? 0),
    actualRows: Number(plan['Actual Rows'] ?? 0),
    sharedHitBlocks: Number(plan['Shared Hit Blocks'] ?? 0),
    sharedReadBlocks: Number(plan['Shared Read Blocks'] ?? 0),
    tempReadBlocks: Number(plan['Temp Read Blocks'] ?? 0),
    tempWrittenBlocks: Number(plan['Temp Written Blocks'] ?? 0),
    nodeTypes: [...nodeTypes].sort(),
    seqScanRelations: [...seqScanRelations].sort(),
  };
}

const config = loadBackendConfig();
assertTestDatabase(config.database, config.environment);
const security = loadSecurityConfig();
const samples = positiveInteger('DARO_PERF_SAMPLES', 20);
const warmups = positiveInteger('DARO_PERF_WARMUPS', 3);
const concurrency = positiveInteger('DARO_PERF_CONCURRENCY', 4);
if (samples > 500 || warmups > 50 || concurrency > 32)
  throw new Error('Discovery benchmark bounds exceeded');

const queryContext = new AsyncLocalStorage();
const logger = createLogger(config, 'tooling', () => {});
const fixtureConfig = readDatabaseConfig(process.env, true);
assertTestDatabase(fixtureConfig, config.environment, true);
const fixtureDatabase = createDatabase(fixtureConfig, logger);
const database = createDatabase(config.database, logger, (durationMs, query) => {
  const current = queryContext.getStore();
  if (!current) return;
  current.queryDurations.push(durationMs);
  current.queryCount += 1;
  if (
    query &&
    current.capturePlans &&
    queryKind(query.sql) === 'select' &&
    current.queries.size < 24
  ) {
    const key = fingerprint(query.sql);
    if (!current.queries.has(key))
      current.queries.set(key, {
        fingerprint: key,
        sql: query.sql,
        parameters: [...query.parameters],
      });
  }
});

await database.checkReadiness();

const datasetRow = (
  await database.pool.query(
    `select
      (select count(*)::int from product) products,
      (select count(*)::int from product where active) active_products,
      (select count(*)::int from sku) skus,
      (select count(*)::int from search_document where visible) visible_search_documents,
      (select count(*)::int from commerce_order where created_at>=now()-interval '30 days') orders_30d,
      (select count(*)::int from commerce_order_line ol join commerce_order o on o.id=ol.order_id
        where o.created_at>=now()-interval '30 days') order_lines_30d`,
  )
).rows[0];

const categoryFixture = (
  await database.pool.query(
    `select c.id,count(distinct pc.product_id)::int product_count
     from category c join product_category pc on pc.category_id=c.id
     join product p on p.id=pc.product_id and p.active
     where c.status='active'
     group by c.id order by product_count desc,c.id limit 1`,
  )
).rows[0];

const brandFixture = (
  await database.pool.query(
    `select b.id,count(*)::int product_count
     from brand b join product p on p.brand_id=b.id and p.active
     where b.status='active'
     group by b.id order by product_count desc,b.id limit 1`,
  )
).rows[0];

const searchFixture = (
  await database.pool.query(
    `select sd.title_normalized
     from search_document sd
     join product p on p.id=sd.resource_id and p.active
     where sd.resource_kind='product' and sd.visible and length(sd.title_normalized)>=5
     order by length(sd.title_normalized) desc,sd.resource_id limit 1`,
  )
).rows[0];

const scenarioDefinitions = [];
if (categoryFixture) {
  const first = await transaction.readTransaction(database.db, (tx) =>
    catalog.categoryProductIds(tx, categoryFixture.id, [categoryFixture.id], 1, 24),
  );
  const deepPage = Math.max(1, Math.min(10, Math.ceil(first.total / 24)));
  scenarioDefinitions.push(
    {
      name: 'category-default-page-1',
      run: () =>
        transaction.readTransaction(database.db, (tx) =>
          catalog.categoryProductIds(tx, categoryFixture.id, [categoryFixture.id], 1, 24),
        ),
    },
    {
      name: 'category-price-asc-page-1',
      run: () =>
        transaction.readTransaction(database.db, (tx) =>
          catalog.categoryProductIds(
            tx,
            categoryFixture.id,
            [categoryFixture.id],
            1,
            24,
            'priceAsc',
          ),
        ),
    },
    {
      name: 'category-best-selling-page-1',
      run: () =>
        transaction.readTransaction(database.db, (tx) =>
          catalog.categoryProductIds(
            tx,
            categoryFixture.id,
            [categoryFixture.id],
            1,
            24,
            'bestSelling',
          ),
        ),
    },
    {
      name: 'category-default-deep-page',
      page: deepPage,
      run: () =>
        transaction.readTransaction(database.db, (tx) =>
          catalog.categoryProductIds(tx, categoryFixture.id, [categoryFixture.id], deepPage, 24),
        ),
    },
  );
}
if (brandFixture)
  scenarioDefinitions.push({
    name: 'brand-price-desc-page-1',
    run: () =>
      transaction.readTransaction(database.db, (tx) =>
        catalog.brandProductIds(tx, brandFixture.id, 1, 24, 'priceDesc'),
      ),
  });

if (searchFixture) {
  const exact = searchFixture.title_normalized;
  const typo = typoVariant(exact);
  const first = await transaction.readTransaction(database.db, (tx) =>
    search.searchProductIds(tx, exact, 1, 24),
  );
  const deepPage = Math.max(1, Math.min(10, Math.ceil(first.total / 24)));
  scenarioDefinitions.push(
    {
      name: 'search-exact-page-1',
      run: () =>
        transaction.readTransaction(database.db, (tx) => search.searchProductIds(tx, exact, 1, 24)),
    },
    {
      name: 'search-short-prefix-page-1',
      run: () =>
        transaction.readTransaction(database.db, (tx) => search.searchProductIds(tx, 'اه', 1, 24)),
    },
    {
      name: 'search-typo-page-1',
      run: () =>
        transaction.readTransaction(database.db, (tx) => search.searchProductIds(tx, typo, 1, 24)),
    },
    {
      name: 'search-price-asc-page-1',
      run: () =>
        transaction.readTransaction(database.db, (tx) =>
          search.searchProductIds(tx, exact, 1, 24, 'priceAsc'),
        ),
    },
    {
      name: 'search-best-selling-page-1',
      run: () =>
        transaction.readTransaction(database.db, (tx) =>
          search.searchProductIds(tx, exact, 1, 24, 'bestSelling'),
        ),
    },
    {
      name: 'search-exact-deep-page',
      page: deepPage,
      run: () =>
        transaction.readTransaction(database.db, (tx) =>
          search.searchProductIds(tx, exact, deepPage, 24),
        ),
    },
  );
}
if (!scenarioDefinitions.length)
  throw new Error('No discovery fixture is available for performance measurement');

const rateLimitScope = 'performance.public.network.' + randomUUID();
scenarioDefinitions.push({
  name: 'shared-network-rate-limit-row',
  kind: 'request-budget-lock',
  run: () =>
    identity.rateLimit(database.db, security.key, rateLimitScope, '198.51.100.42', 1_000_000),
});

async function runOne(definition, capturePlans) {
  const sample = {
    queryCount: 0,
    queryDurations: [],
    queries: new Map(),
    capturePlans,
  };
  const start = performance.now();
  await queryContext.run(sample, definition.run);
  return {
    requestMs: performance.now() - start,
    queryCount: sample.queryCount,
    queryDurations: sample.queryDurations,
    queries: sample.queries,
  };
}

async function explainQueries(queries) {
  const results = [];
  for (const query of queries.values()) {
    try {
      const explained = await database.pool.query(
        'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + query.sql,
        query.parameters,
      );
      results.push({
        fingerprint: query.fingerprint,
        ...planSummary(explained.rows[0]?.['QUERY PLAN']),
      });
    } catch (error) {
      results.push({
        fingerprint: query.fingerprint,
        available: false,
        errorCode:
          error && typeof error === 'object' && 'code' in error
            ? String(error.code)
            : 'EXPLAIN_FAILED',
      });
    }
  }
  return results;
}

const results = [];
for (const definition of scenarioDefinitions) {
  for (let index = 0; index < warmups; index += 1) await runOne(definition, false);

  const requestSamples = [];
  const querySamples = [];
  const queryCounts = [];
  let capturedQueries = new Map();
  let maxPoolWaiting = 0;
  let maxPoolTotal = 0;
  let maxPoolIdle = 0;
  const poolSample = () => {
    maxPoolWaiting = Math.max(maxPoolWaiting, database.pool.waitingCount);
    maxPoolTotal = Math.max(maxPoolTotal, database.pool.totalCount);
    maxPoolIdle = Math.max(maxPoolIdle, database.pool.idleCount);
  };
  const timer = setInterval(poolSample, 5);
  timer.unref();
  try {
    for (let completed = 0; completed < samples;) {
      const batch = Math.min(concurrency, samples - completed);
      const measured = await Promise.all(
        Array.from({ length: batch }, (_, index) =>
          runOne(definition, completed === 0 && index === 0),
        ),
      );
      for (const item of measured) {
        requestSamples.push(item.requestMs);
        querySamples.push(...item.queryDurations);
        queryCounts.push(item.queryCount);
        if (item.queries.size) capturedQueries = item.queries;
      }
      completed += batch;
      poolSample();
    }
  } finally {
    clearInterval(timer);
  }

  results.push({
    name: definition.name,
    kind: definition.kind ?? 'discovery',
    ...(definition.page ? { page: definition.page } : {}),
    samples,
    concurrency,
    requestLatencyMs: {
      p50: round(percentile(requestSamples, 50)),
      p95: round(percentile(requestSamples, 95)),
      p99: round(percentile(requestSamples, 99)),
      max: round(Math.max(...requestSamples)),
    },
    databaseQueryLatencyMs: {
      p50: round(percentile(querySamples, 50)),
      p95: round(percentile(querySamples, 95)),
      p99: round(percentile(querySamples, 99)),
      max: round(querySamples.length ? Math.max(...querySamples) : 0),
    },
    sqlStatementsPerRequest: {
      min: Math.min(...queryCounts),
      max: Math.max(...queryCounts),
      average: round(queryCounts.reduce((sum, value) => sum + value, 0) / queryCounts.length),
    },
    pool: {
      configuredMax: config.database.poolMax,
      maxTotal: maxPoolTotal,
      maxIdle: maxPoolIdle,
      maxWaiting: maxPoolWaiting,
    },
    explainAnalyze: await explainQueries(capturedQueries),
  });
}

const representativeMinimums = {
  activeProducts: optionalNonNegativeInteger('DARO_PERF_MIN_ACTIVE_PRODUCTS'),
  visibleSearchDocuments: optionalNonNegativeInteger('DARO_PERF_MIN_SEARCH_DOCUMENTS'),
  orders30d: optionalNonNegativeInteger('DARO_PERF_MIN_ORDERS_30D'),
  concurrency: optionalNonNegativeInteger('DARO_PERF_MIN_CONCURRENCY'),
};
const representativeConfigured = Object.values(representativeMinimums).every(
  (value) => value !== null,
);
const representative =
  representativeConfigured &&
  Number(datasetRow.active_products) >= representativeMinimums.activeProducts &&
  Number(datasetRow.visible_search_documents) >= representativeMinimums.visibleSearchDocuments &&
  Number(datasetRow.orders_30d) >= representativeMinimums.orders30d &&
  concurrency >= representativeMinimums.concurrency;

const budgets = {
  p95Ms: optionalPositiveNumber('DARO_PERF_BUDGET_P95_MS'),
  p99Ms: optionalPositiveNumber('DARO_PERF_BUDGET_P99_MS'),
  dbQueryP95Ms: optionalPositiveNumber('DARO_PERF_BUDGET_DB_QUERY_P95_MS'),
  maxPoolWaiting: optionalNonNegativeInteger('DARO_PERF_BUDGET_MAX_POOL_WAITING'),
};
const budgetsConfigured = Object.values(budgets).every((value) => value !== null);
const discoveryResults = results.filter((result) => result.kind === 'discovery');
const budgetEvaluation = budgetsConfigured
  ? {
      status: discoveryResults.every(
        (result) =>
          result.requestLatencyMs.p95 <= budgets.p95Ms &&
          result.requestLatencyMs.p99 <= budgets.p99Ms &&
          result.databaseQueryLatencyMs.p95 <= budgets.dbQueryP95Ms &&
          result.pool.maxWaiting <= budgets.maxPoolWaiting,
      )
        ? 'pass'
        : 'fail',
      budgets,
    }
  : { status: 'not_configured', budgets };

const report = {
  schemaVersion: 1,
  measuredAt: new Date().toISOString(),
  environment: config.environment,
  release: config.release,
  evidenceClass: representative ? 'representative-owner-thresholds' : 'local-lab-only',
  representative,
  representativeConfigured,
  representativeMinimums,
  dataset: {
    products: Number(datasetRow.products),
    activeProducts: Number(datasetRow.active_products),
    skus: Number(datasetRow.skus),
    visibleSearchDocuments: Number(datasetRow.visible_search_documents),
    orders30d: Number(datasetRow.orders_30d),
    orderLines30d: Number(datasetRow.order_lines_30d),
    largestActiveCategoryProducts: Number(categoryFixture?.product_count ?? 0),
    largestActiveBrandProducts: Number(brandFixture?.product_count ?? 0),
  },
  runner: { samples, warmups, concurrency, pageSize: 24 },
  budgetEvaluation,
  scenarios: results,
  limitations: [
    'No production customer, order or search-query values are emitted.',
    'EXPLAIN output stores fingerprints and plan summaries, not SQL parameters.',
    'A local-lab-only result is not production SLO evidence.',
    'Network/CDN/browser latency and real shared-NAT behavior require staging or production-like request-layer measurement.',
  ],
};

await mkdir(resolve(root, '.local'), { recursive: true });
const output = resolve(root, process.env.DARO_PERF_OUTPUT ?? '.local/discovery-performance.json');
if (
  !output.startsWith(resolve(root, '.local')) &&
  process.env.DARO_PERF_ALLOW_EXTERNAL_OUTPUT !== 'true'
)
  throw new Error('Performance output must stay under .local unless explicitly authorized');
await writeFile(output, JSON.stringify(report, null, 2) + '\n', 'utf8');
process.stdout.write(
  JSON.stringify(
    {
      output,
      evidenceClass: report.evidenceClass,
      representative: report.representative,
      budgetStatus: report.budgetEvaluation.status,
      dataset: report.dataset,
      scenarios: report.scenarios.map((item) => ({
        name: item.name,
        p95Ms: item.requestLatencyMs.p95,
        p99Ms: item.requestLatencyMs.p99,
        maxSql: item.sqlStatementsPerRequest.max,
        poolWaiting: item.pool.maxWaiting,
      })),
    },
    null,
    2,
  ) + '\n',
);

await fixtureDatabase.pool.query('delete from identity_rate_limit where scope_code=$1', [
  rateLimitScope,
]);
await fixtureDatabase.close();
await database.close();
