import { execFile as execFileCallback } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { root } from './process.mjs';

const execFile = promisify(execFileCallback);
const local = resolve(root, '.local');
const compose = [
  'compose',
  '--env-file',
  resolve(local, 'compose.env'),
  '-f',
  resolve(root, 'infrastructure/compose.yaml'),
];

async function docker(args, options = {}) {
  return execFile('docker', args, {
    cwd: root,
    maxBuffer: 4 * 1024 * 1024,
    windowsHide: true,
    ...options,
  });
}

function safeDatabaseName(name) {
  if (!/^daromarket_rehearsal_[0-9]+$/.test(name))
    throw new Error('Unsafe rehearsal database name');
  return name;
}
async function psql(container, password, database, sql) {
  const result = await docker([
    'exec',
    '-e',
    `PGPASSWORD=${password}`,
    container,
    'psql',
    '-X',
    '-v',
    'ON_ERROR_STOP=1',
    '-U',
    'postgres',
    '-d',
    database,
    '-Atqc',
    sql,
  ]);
  return result.stdout.trim();
}

function criticalCountSql() {
  return `select json_build_object(
    'product',(select count(*) from product),
    'route_claim',(select count(*) from route_claim),
    'audit_log',(select count(*) from audit_log),
    'outbox_event',(select count(*) from outbox_event),
    'inventory_movement',(select count(*) from inventory_movement)
  )::text`;
}

export async function runRecoveryRehearsal() {
  const provision = JSON.parse(await readFile(resolve(local, 'provision.json'), 'utf8'));
  if (!/^[a-f0-9]{48}$/.test(provision.postgresTest ?? ''))
    throw new Error('Invalid local test PostgreSQL credential');

  const { stdout } = await docker([...compose, 'ps', '-q', 'postgres-test']);
  const container = stdout.trim();
  if (!/^[a-f0-9]+$/i.test(container)) throw new Error('Local postgres-test container unavailable');
  const database = safeDatabaseName(`daromarket_rehearsal_${process.pid}`);
  const dump = `/tmp/${database}.dump`;
  const started = Date.now();
  let created = false;
  try {
    const sourceCounts = await psql(
      container,
      provision.postgresTest,
      'daromarket_test',
      criticalCountSql(),
    );
    await docker([
      'exec',
      '-e',
      `PGPASSWORD=${provision.postgresTest}`,
      container,
      'pg_dump',
      '-U',
      'postgres',
      '-d',
      'daromarket_test',
      '-Fc',
      '-f',
      dump,
    ]);
    await psql(
      container,
      provision.postgresTest,
      'postgres',
      `create database ${database} template template0`,
    );
    created = true;
    await docker([
      'exec',
      '-e',
      `PGPASSWORD=${provision.postgresTest}`,
      container,
      'pg_restore',
      '-U',
      'postgres',
      '-d',
      database,
      '--no-owner',
      '--no-privileges',
      dump,
    ]);

    const restoredCounts = await psql(
      container,
      provision.postgresTest,
      database,
      criticalCountSql(),
    );
    if (restoredCounts !== sourceCounts)
      throw new Error('Critical row counts differ after restore');
    const readiness = await psql(
      container,
      provision.postgresTest,
      database,
      `select ((current_setting('server_version_num')::int between 180000 and 189999)
       and exists(select 1 from pg_extension where extname='pg_trgm')
       and exists(select 1 from pgboss.version))::text`,
    );
    if (readiness !== 'true') throw new Error('Restored database readiness mismatch');
    const invalidFks = await psql(
      container,
      provision.postgresTest,
      database,
      `select count(*) from pg_constraint where contype='f' and not convalidated`,
    );
    if (invalidFks !== '0') throw new Error('Restored database has unvalidated foreign keys');

    console.log(
      `PASS: isolated test backup/restore rehearsal verified in ${Date.now() - started} ms.`,
    );
  } finally {
    if (created)
      await psql(
        container,
        provision.postgresTest,
        'postgres',
        `drop database if exists ${database} with (force)`,
      ).catch(() => undefined);
    await docker(['exec', container, 'rm', '-f', dump]).catch(() => undefined);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await runRecoveryRehearsal().catch((error) => {
    process.stderr.write(
      (error instanceof Error ? error.message : 'Recovery rehearsal failed') + '\n',
    );
    process.exitCode = 1;
  });
