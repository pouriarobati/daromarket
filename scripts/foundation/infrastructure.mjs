import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { root, spawnCommand, completion } from './process.mjs';
const directory = resolve(root, '.local');
const secret = () => randomBytes(24).toString('hex');
const connection = (user, password, port, database) =>
  'postgresql://' + user + ':' + password + '@127.0.0.1:' + port + '/' + database;
const port = (name, fallback) => {
  const value = process.env[name] ?? String(fallback);
  if (!/^\d+$/.test(value)) throw new Error('Invalid port in ' + name);
  const numeric = Number(value);
  if (numeric < 1024 || numeric > 65535) throw new Error('Port out of range in ' + name);
  return numeric;
};
const postgresPort = port('DARO_POSTGRES_PORT', 57542);
const postgresTestPort = port('DARO_POSTGRES_TEST_PORT', 57543);
const s3Port = port('DARO_S3_PORT', 53900);
async function initialize() {
  try {
    await access(resolve(directory, 'provision.json'));
    throw new Error('Local configuration already exists; no credentials were changed');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const credentials = {
    postgres: secret(),
    postgresTest: secret(),
    owner: secret(),
    runtime: secret(),
    testOwner: secret(),
    testRuntime: secret(),
    s3Access: 'GK' + randomBytes(12).toString('hex'),
    s3Secret: secret(),
    rpc: randomBytes(32).toString('hex'),
  };
  async function save(name, text) {
    await writeFile(resolve(directory, name), text, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
  }
  const env = (values) =>
    Object.entries(values)
      .map(([key, value]) => key + '=' + JSON.stringify(value))
      .join('\n') + '\n';
  const common = {
    DARO_ENV: 'development',
    DARO_TRUST_PROXY_CIDRS: '127.0.0.1/32,::1/128',
    DARO_DB_TLS: 'disable',
    DARO_DB_POOL_MAX: '5',
    DARO_HOST: '127.0.0.1',
    DARO_API_PORT: '3100',
    DARO_WORKER_PORT: '3101',
    DARO_RELEASE: 'local',
    DARO_LOG_LEVEL: 'info',
    DARO_TELEMETRY_ENABLED: 'false',
    DARO_S3_ENDPOINT: 'http://127.0.0.1:' + s3Port,
    DARO_S3_REGION: 'garage',
    DARO_S3_BUCKET: 'foundation-local',
    DARO_S3_ACCESS_KEY: credentials.s3Access,
    DARO_S3_SECRET_KEY: credentials.s3Secret,
  };
  const runtime = connection('daromarket_runtime', credentials.runtime, postgresPort, 'daromarket');
  const owner = connection('daromarket_migrator', credentials.owner, postgresPort, 'daromarket');
  const testRuntime = connection(
    'daromarket_test_runtime',
    credentials.testRuntime,
    postgresTestPort,
    'daromarket_test',
  );
  const testOwner = connection(
    'daromarket_test_migrator',
    credentials.testOwner,
    postgresTestPort,
    'daromarket_test',
  );
  // Operational/bootstrap credentials are never placed in API, worker or UI profiles.
  await save(
    'compose.env',
    env({
      POSTGRES_PASSWORD: credentials.postgres,
      POSTGRES_TEST_PASSWORD: credentials.postgresTest,
      GARAGE_ACCESS_KEY: credentials.s3Access,
      GARAGE_SECRET_KEY: credentials.s3Secret,
    }),
  );
  await save(
    'api.env',
    env({ ...common, DARO_DB_URL: runtime, DARO_DEV_DISABLE_STAFF_TOTP: 'true' }),
  );
  await save('worker.env', env({ ...common, DARO_DB_URL: runtime }));
  await save(
    'test.env',
    env({
      ...common,
      DARO_ENV: 'test',
      DARO_LOG_LEVEL: 'error',
      DARO_DB_URL: testRuntime,
      DARO_MIGRATION_DB_URL: testOwner,
    }),
  );
  await save(
    'migration.env',
    env({
      DARO_ENV: 'development',
      DARO_DB_TLS: 'disable',
      DARO_MIGRATION_DB_URL: owner,
      DARO_TEST_MIGRATION_DB_URL: testOwner,
    }),
  );
  await save(
    'storefront.env',
    env({
      DARO_ENV: 'development',
      DARO_API_ORIGIN: 'http://127.0.0.1:3100',
      DARO_PUBLIC_ORIGIN: 'http://localhost:3000',
      DARO_MEDIA_ORIGIN: 'http://localhost:3100',
      NEXT_TELEMETRY_DISABLED: '1',
    }),
  );
  await save('admin.env', env({ VITE_API_ORIGIN: '' }));
  await save(
    'garage.toml',
    'metadata_dir = "/var/lib/garage/meta"\ndata_dir = "/var/lib/garage/data"\ndb_engine = "sqlite"\nreplication_factor = 1\nrpc_bind_addr = "0.0.0.0:3901"\nrpc_public_addr = "127.0.0.1:3901"\nrpc_secret = "' +
      credentials.rpc +
      '"\n[s3_api]\ns3_region = "garage"\napi_bind_addr = "0.0.0.0:3900"\n',
  );
  await save('provision.json', JSON.stringify(credentials));
  console.log('Generated private .local profiles. Preserve them while local volumes exist.');
}
async function compose(args) {
  await completion(
    spawnCommand('docker', [
      'compose',
      '--env-file',
      resolve(directory, 'compose.env'),
      '-f',
      resolve(root, 'infrastructure/compose.yaml'),
      ...args,
    ]),
    'Docker Compose',
  );
}
async function provision() {
  const credentials = JSON.parse(await readFile(resolve(directory, 'provision.json'), 'utf8'));
  const require = createRequire(resolve(root, 'apps/api/package.json'));
  const { Client } = require('pg');
  for (const test of [false, true]) {
    const database = test ? 'daromarket_test' : 'daromarket';
    const owner = database + '_migrator';
    const runtime = database + '_runtime';
    const client = new Client({
      host: '127.0.0.1',
      port: test ? postgresTestPort : postgresPort,
      user: 'postgres',
      database: 'postgres',
      password: test ? credentials.postgresTest : credentials.postgres,
      connectionTimeoutMillis: 3000,
    });
    try {
      await client.connect();
      for (const [role, password] of [
        [owner, test ? credentials.testOwner : credentials.owner],
        [runtime, test ? credentials.testRuntime : credentials.runtime],
      ]) {
        if (
          !/^daromarket(?:_test)?_(?:migrator|runtime)$/.test(role) ||
          !/^[a-f0-9]{48}$/.test(password)
        )
          throw new Error('Invalid generated provisioning identity');
        if (!(await client.query('select 1 from pg_roles where rolname=$1', [role])).rowCount)
          await client.query(
            'create role ' +
              role +
              " login password '" +
              password +
              "' nosuperuser nocreatedb nocreaterole noreplication",
          );
      }
      if (!(await client.query('select 1 from pg_database where datname=$1', [database])).rowCount)
        await client.query('create database ' + database + ' owner ' + owner);
      await client.query('revoke all on database ' + database + ' from public');
      await client.query('revoke temporary on database ' + database + ' from public, ' + runtime);
      await client.query('grant connect on database ' + database + ' to ' + owner + ', ' + runtime);
    } finally {
      await client.end();
    }
  }
  // Garage has no shell healthcheck binary; its signed S3 check is part of integration tests.
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      // Garage listener is bound to loopback for local/test infrastructure only.
      await fetch('http://127.0.0.1:' + s3Port, { signal: AbortSignal.timeout(1000) }); // nosemgrep: typescript.react.security.react-insecure-request.react-insecure-request
      console.log('Local database roles and S3 listener ready');
      return;
    } catch {
      await delay(1000);
    }
  }
  throw new Error('Local S3 listener did not start');
}
export async function infrastructure(task) {
  if (task === 'env:init') return initialize();
  if (task === 'infra:up') {
    await compose(['up', '-d', '--wait', '--wait-timeout', '90']);
    await provision();
    return;
  }
  if (task === 'infra:down')
    return compose([
      'down',
      ...(process.env.DARO_CI_EPHEMERAL === 'true' ? ['--volumes', '--remove-orphans'] : []),
    ]);
  if (task === 'infra:status') return compose(['ps']);
  throw new Error('Unknown infrastructure action');
}
