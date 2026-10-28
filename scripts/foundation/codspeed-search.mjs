import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { localEnvironment, root } from './process.mjs';

const scenarios = {
  'exact-title': { query: null, sort: undefined },
  'short-prefix': { query: 'اه', sort: undefined },
  'folded-ahan': { query: 'اهن', sort: undefined },
  'fuzzy-typo': { query: 'ویتامبن', sort: undefined },
  'fuzzy-multiword': { query: 'مولتی ویتامن', sort: undefined },
  'best-selling': { query: 'ویتامین', sort: 'bestSelling' },
};
const scenarioName = process.argv[2];
if (!Object.hasOwn(scenarios, scenarioName)) {
  throw new Error('Expected a known search benchmark scenario');
}

// Local setup uses .local/test.env. CI may provide an equivalent test-only
// environment directly. Never allow this harness to connect to live data.
if (process.env.DARO_ENV !== 'test' || !process.env.DARO_DB_URL) {
  Object.assign(process.env, await localEnvironment('test'));
}

const fromApi = (file) => import(pathToFileURL(resolve(root, 'apps/api/dist', file)).href);
const [
  { loadBackendConfig, assertTestDatabase },
  { createDatabase },
  { createLogger },
  { readTransaction },
  { searchProductIds },
] = await Promise.all([
  fromApi('config/environment.js'),
  fromApi('foundation/database.js'),
  fromApi('foundation/logging.js'),
  fromApi('foundation/transaction.js'),
  fromApi('modules/search/application.js'),
]);

const config = loadBackendConfig();
assertTestDatabase(config.database, config.environment);
const logger = createLogger(config, 'tooling', () => {});
const database = createDatabase(config.database, logger);
try {
  let { query, sort } = scenarios[scenarioName];
  if (query === null) {
    const result = await database.pool.query(`
      select sd.title_normalized
      from search_document sd
      join search_control sc on sc.active_generation_id=sd.generation_id
        and sc.scope_code='public'
      join product p on p.id=sd.resource_id and p.active
      join route_claim r on r.id=sd.route_id and r.status='active'
      where sd.resource_kind='product' and sd.visible
        and length(sd.title_normalized) between 8 and 40
      order by abs(length(sd.title_normalized)-20),sd.resource_id
      limit 1
    `);
    query = result.rows[0]?.title_normalized;
    if (!query) throw new Error('No representative active product title in the test database');
  }

  const iterations = 4;
  let lastResult;
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    lastResult = await readTransaction(database.db, (tx) =>
      searchProductIds(tx, query, 1, 24, sort),
    );
    assert.ok(Number.isInteger(lastResult.total) && lastResult.total >= 0);
    assert.ok(lastResult.ids.length <= 24);
  }
  // Never emit customer, order, query text or connection information.
  process.stdout.write(
    JSON.stringify({
      scenario: scenarioName,
      iterations,
      total: lastResult.total,
      returned: lastResult.ids.length,
    }) + '\n',
  );
} finally {
  await database.close();
}
