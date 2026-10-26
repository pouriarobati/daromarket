import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root, assertRuntime } from './process.mjs';
import {
  readDatabaseConfig,
  assertTestDatabase,
  loadBackendConfig,
} from '../../apps/api/dist/config/environment.js';
import { createDatabase } from '../../apps/api/dist/foundation/database.js';
import { loadSecurityConfig } from '../../apps/api/dist/config/security.js';
import { provisionReferences } from '../../apps/api/dist/workflows/provision.js';
import { createHttpApp } from '../../apps/api/dist/http/app.js';
import { initializeTelemetry } from '../../apps/api/dist/foundation/telemetry.js';
assertRuntime();
const config = readDatabaseConfig(process.env, true);
assertTestDatabase(config, 'test', true);
const requireApi = createRequire(resolve(root, 'apps/api/package.json'));
const { sql } = await import(pathToFileURL(requireApi.resolve('kysely')).href);
const { Migrator } = await import(pathToFileURL(requireApi.resolve('kysely/migration')).href);
const owner = createDatabase(config, () => {}),
  schema = 'phase05_' + randomUUID().replaceAll('-', '');
if (!/^phase05_[a-f0-9]{32}$/.test(schema)) throw new Error('Unsafe test namespace');
let shadow;
try {
  await sql`create schema ${sql.id(schema)}`.execute(owner.db);
  await sql`grant usage on schema ${sql.id(schema)} to daromarket_test_runtime`.execute(owner.db);
  await sql`alter default privileges in schema ${sql.id(schema)} grant select,insert,update,delete on tables to daromarket_test_runtime`.execute(
    owner.db,
  );
  const url = new URL(config.url);
  url.searchParams.set('options', '-c search_path=' + schema + ',public');
  shadow = createDatabase({ ...config, url: url.href }, () => {});
  const files = (await readdir(resolve(root, 'apps/api/migrations')))
    .filter((name) => /^\d{4}_[a-z0-9_]+\.js$/.test(name))
    .sort();
  const migrations = {};
  for (const file of files)
    migrations[file] = await import(pathToFileURL(resolve(root, 'apps/api/migrations', file)).href);
  const migrator = new Migrator({
    db: shadow.db,
    migrationTableSchema: schema,
    provider: { getMigrations: () => Promise.resolve(migrations) },
  });
  const first = await migrator.migrateTo(files[1]);
  if (first.error) throw first.error;
  const upgrade = await migrator.migrateToLatest();
  if (upgrade.error) throw upgrade.error;
  const repeat = await migrator.migrateToLatest();
  if (repeat.error || repeat.results?.length) throw new Error('Migration replay changed schema');
  const result =
    await sql`select count(*)::int n from information_schema.tables where table_schema=${schema}`.execute(
      shadow.db,
    );
  if (result.rows[0].n < 30) throw new Error('Incomplete slice schema');
  const immutable =
    await sql`select has_table_privilege('daromarket_test_runtime',${schema + '.audit_log'},'UPDATE') as writable`.execute(
      shadow.db,
    );
  if (immutable.rows[0].writable) throw new Error('Audit mutation permission leaked');
  const policyGrant =
    await sql`select has_table_privilege('daromarket_test_runtime',${schema + '.commerce_checkout_policy'},'SELECT') as can_read,
      has_table_privilege('daromarket_test_runtime',${schema + '.commerce_checkout_policy'},'UPDATE') as can_update,
      has_table_privilege('daromarket_test_runtime',${schema + '.commerce_checkout_policy'},'INSERT') as can_insert,
      has_table_privilege('daromarket_test_runtime',${schema + '.commerce_checkout_policy'},'DELETE') as can_delete`.execute(
      shadow.db,
    );
  const policy = policyGrant.rows[0];
  if (!policy.can_read || !policy.can_update || policy.can_insert || policy.can_delete)
    throw new Error('Minimum order policy runtime grants are not least-privilege');

  const backend = loadBackendConfig(),
    runtimeUrl = new URL(backend.database.url);
  runtimeUrl.searchParams.set('options', '-c search_path=' + schema + ',public');
  const cleanConfig = { ...backend, database: { ...backend.database, url: runtimeUrl.href } },
    security = loadSecurityConfig();
  const runtime = createDatabase(cleanConfig.database, () => {}),
    telemetry = initializeTelemetry(cleanConfig, 'api');
  let service;
  try {
    await provisionReferences(runtime.db, security.publicOrigin);
    service = await createHttpApp(cleanConfig, telemetry, { security, logger: () => {} });
    const http = service.app.getHttpAdapter().getInstance();
    const publicResult = await http.inject({ method: 'GET', url: '/api/v1/storefront/navigation' });
    const protectedResult = await http.inject({ method: 'GET', url: '/api/v1/admin/products' });
    const errorId = randomUUID();
    const errorIngest = await http.inject({
      method: 'POST',
      url: '/api/v1/storefront/errors/events',
      headers: { origin: security.publicOrigin, 'idempotency-key': randomUUID() },
      payload: {
        events: [
          {
            id: errorId,
            code: 'JsException',
            routeClass: 'product',
            deviceClass: 'mobile',
            release: 'migration-test',
          },
        ],
      },
    });
    if (errorIngest.statusCode !== 202 || errorIngest.json().accepted !== 1)
      throw new Error(
        'Error monitoring ingestion failed in isolated schema: ' + errorIngest.statusCode,
      );
    const persistedError =
      await sql`select source,code,route_class from operational_error_event where id=${errorId}`.execute(
        runtime.db,
      );
    if (
      persistedError.rows.length !== 1 ||
      persistedError.rows[0].source !== 'storefront' ||
      persistedError.rows[0].code !== 'JsException' ||
      persistedError.rows[0].route_class !== 'product'
    )
      throw new Error('Error monitoring row missing or incorrect in isolated schema');
    const protectedErrorReport = await http.inject({
      method: 'GET',
      url: '/api/v1/admin/errors/report',
    });
    if (protectedErrorReport.statusCode !== 401)
      throw new Error('Error monitoring Admin report permission boundary failed');
    if (publicResult.statusCode !== 200 || protectedResult.statusCode !== 401)
      throw new Error('Clean schema application boot failed');
    if (publicResult.json().categories.length)
      throw new Error('Unexpected commerce seed in clean schema');
  } finally {
    await service?.close();
    await runtime.close();
    await telemetry.shutdown();
  }
  console.log(
    'PASS clean application migration, partial-to-latest upgrade, repeat no-op, runtime application boot, empty public catalog, protected Admin and append-only role grants in isolated namespace',
  );
} finally {
  await shadow?.close();
  // Only this freshly-created, random, validated namespace in the fail-closed test database is removed.
  if (!/^phase05_[a-f0-9]{32}$/.test(schema)) throw new Error('Unsafe cleanup namespace');
  await sql`drop schema if exists ${sql.id(schema)} cascade`.execute(owner.db);
  await owner.close();
}
