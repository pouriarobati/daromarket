import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sql } from 'kysely';
import { Migrator, type Migration } from 'kysely/migration';
import {
  readDatabaseConfig,
  assertTestDatabase,
  type DatabaseConfig,
} from './config/environment.js';
import { createDatabase } from './foundation/database.js';
import { prepareQueueSchema } from './foundation/jobs.js';
import { createLogger } from './foundation/logging.js';
async function execute(config: DatabaseConfig, test: boolean, task: string): Promise<void> {
  if (test) assertTestDatabase(config, 'test', true);
  const database = createDatabase(
    config,
    createLogger(
      { environment: test ? 'test' : 'development', release: 'local', logLevel: 'info' },
      'tooling',
    ),
  );
  const runtime = test ? 'daromarket_test_runtime' : 'daromarket_runtime';
  const databaseName = test ? 'daromarket_test' : 'daromarket';
  try {
    if (task === 'db:prepare') {
      await sql`create extension if not exists pg_trgm`.execute(database.db);
      await sql
        .raw('revoke connect,temporary on database ' + databaseName + ' from public')
        .execute(database.db);
      await sql
        .raw('revoke temporary on database ' + databaseName + ' from ' + runtime)
        .execute(database.db);
      await sql
        .raw('grant connect on database ' + databaseName + ' to ' + runtime)
        .execute(database.db);
      await sql`revoke create on schema public from public`.execute(database.db);
      await prepareQueueSchema(config);
      for (const schema of ['public', 'pgboss']) {
        await sql.raw('revoke all on schema ' + schema + ' from public').execute(database.db);
        await sql.raw('grant usage on schema ' + schema + ' to ' + runtime).execute(database.db);
        if (schema === 'pgboss')
          await sql
            .raw(
              'grant select,insert,update,delete on all tables in schema ' +
                schema +
                ' to ' +
                runtime,
            )
            .execute(database.db);
        await sql
          .raw('grant usage,select on all sequences in schema ' + schema + ' to ' + runtime)
          .execute(database.db);
        await sql
          .raw(
            'alter default privileges in schema ' +
              schema +
              ' grant select,insert,update,delete on tables to ' +
              runtime,
          )
          .execute(database.db);
        await sql
          .raw(
            'alter default privileges in schema ' +
              schema +
              ' grant usage,select on sequences to ' +
              runtime,
          )
          .execute(database.db);
      }
      console.log((test ? 'test' : 'development') + ' foundation schema prepared');
    } else if (task === 'db:status') {
      await database.checkReadiness();
      const privileges = (
        await sql<{ temporary: boolean; createPublic: boolean }>`
          select
            has_database_privilege(${runtime}, current_database(), 'TEMP') as temporary,
            has_schema_privilege(${runtime}, 'public', 'CREATE') as "createPublic"
        `.execute(database.db)
      ).rows[0];
      if (!privileges || privileges.temporary || privileges.createPublic)
        throw new Error('Runtime database privileges are too broad');
      console.log(
        (test ? 'test' : 'development') + ' PostgreSQL 18 / pg_trgm / pg-boss schema ready',
      );
    } else if (task === 'db:migrate') {
      const directory = fileURLToPath(new URL('../migrations/', import.meta.url));
      const files = (await readdir(directory))
        .filter((file) => /^\d{4}_[a-z0-9_]+\.js$/.test(file))
        .sort();
      if (!files.length) {
        console.log('No application migrations: Phase 04 creates no baseline or commerce tables');
        return;
      }
      const migrations: Record<string, Migration> = {};
      for (const file of files) {
        const module: unknown = await import(pathToFileURL(resolve(directory, file)).href);
        if (
          !module ||
          typeof module !== 'object' ||
          !('up' in module) ||
          typeof module.up !== 'function'
        )
          throw new Error('Invalid migration module');
        migrations[file] = module as Migration;
      }
      const migrator = new Migrator({
        db: database.db,
        provider: { getMigrations: () => Promise.resolve(migrations) },
      });
      const result = await migrator.migrateToLatest();
      if (result.error) throw new Error('Migration failed');
      console.log('Application migrations applied');
    } else throw new Error('Unknown database command');
  } finally {
    await database.close();
  }
}
async function main(): Promise<void> {
  const task = process.argv[2] ?? '';
  if (!['db:prepare', 'db:status', 'db:migrate'].includes(task))
    throw new Error('Unknown database command');
  await execute(readDatabaseConfig(process.env, true), false, task);
  const testUrl = process.env['DARO_TEST_MIGRATION_DB_URL'];
  if (testUrl)
    await execute(
      readDatabaseConfig(
        { ...process.env, DARO_ENV: 'test', DARO_MIGRATION_DB_URL: testUrl },
        true,
      ),
      true,
      task,
    );
}
await main().catch(() => {
  process.stderr.write(
    'Database operation failed; check private configuration, connectivity and migration permissions.\n',
  );
  process.exitCode = 1;
});
