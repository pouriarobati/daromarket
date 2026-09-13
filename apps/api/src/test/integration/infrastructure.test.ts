import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { sql } from 'kysely';
import { Migrator } from 'kysely/migration';
import { PgBoss } from 'pg-boss';
import { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import {
  loadBackendConfig,
  readDatabaseConfig,
  assertTestDatabase,
} from '../../config/environment.js';
import { createDatabase, connectionOptions } from '../../foundation/database.js';
import { createQueueRuntime } from '../../foundation/jobs.js';
import { createStorage } from '../../foundation/storage.js';
import { createLogger } from '../../foundation/logging.js';
const config = loadBackendConfig();
assertTestDatabase(config.database, config.environment);
const ownerConfig = readDatabaseConfig(undefined, true);
assertTestDatabase(ownerConfig, config.environment, true);
const logger = createLogger(config, 'tooling');
await test(
  'isolated PG18 migration, typed transaction rollback, runtime DDL denial, pg_trgm and queue retry',
  { timeout: 45000 },
  async () => {
    const owner = createDatabase(ownerConfig, logger);
    const runtime = createDatabase(config.database, logger);
    const suffix = randomUUID().replaceAll('-', '');
    const schema = 'test_' + suffix;
    const queue = 'foundation-' + suffix;
    const ddlBoss = new PgBoss({
      ...connectionOptions(ownerConfig),
      schema: 'pgboss',
      migrate: false,
      supervise: false,
      schedule: false,
    });
    const boss = createQueueRuntime(config.database, logger);
    const failures: Error[] = [];
    boss.on('error', (error) => failures.push(error));
    try {
      await runtime.checkReadiness();
      const role = await runtime.pool.query<{
        superuser: boolean;
        createDb: boolean;
        createRole: boolean;
      }>(
        'select rolsuper as superuser,rolcreatedb as "createDb",rolcreaterole as "createRole" from pg_roles where rolname=current_user',
      );
      assert.deepEqual(role.rows[0], { superuser: false, createDb: false, createRole: false });
      await assert.rejects(runtime.pool.query('create table public.forbidden_probe(id integer)'), {
        code: '42501',
      });
      await assert.rejects(runtime.pool.query('create temp table forbidden_probe(id integer)'), {
        code: '42501',
      });
      await owner.db.schema.createSchema(schema).execute();
      const migrator = new Migrator({
        db: owner.db,
        migrationTableSchema: schema,
        provider: {
          getMigrations: () =>
            Promise.resolve({
              '001_fixture': {
                up: async (db) => {
                  await db.schema
                    .withSchema(schema)
                    .createTable('probe')
                    .addColumn('id', 'integer', (c) => c.primaryKey())
                    .execute();
                },
              },
            }),
        },
      });
      assert.equal((await migrator.migrateToLatest()).error, undefined);
      await sql
        .raw('grant usage on schema ' + schema + ' to daromarket_test_runtime')
        .execute(owner.db);
      await sql
        .raw('grant select,insert on ' + schema + '.probe to daromarket_test_runtime')
        .execute(owner.db);
      await runtime.db.transaction().execute(async (tx) => {
        await sql`insert into ${sql.table(schema + '.probe')}(id) values(1)`.execute(tx);
      });
      await assert.rejects(
        runtime.db.transaction().execute(async (tx) => {
          await sql`insert into ${sql.table(schema + '.probe')}(id) values(2)`.execute(tx);
          throw new Error('controlled rollback');
        }),
        /controlled rollback/,
      );
      assert.deepEqual(
        (
          await sql<{ id: number }>`select id from ${sql.table(schema + '.probe')}`.execute(
            runtime.db,
          )
        ).rows,
        [{ id: 1 }],
      );
      assert.equal(
        (
          await sql<{
            score: number;
          }>`select similarity('foundation','foundation') as score`.execute(runtime.db)
        ).rows[0]?.score,
        1,
      );
      await ddlBoss.start();
      await ddlBoss.createQueue(queue, { retryLimit: 1, retryDelay: 1 });
      await ddlBoss.stop();
      // New partition permissions are supplied by the owner's default privileges.
      await boss.start();
      let attempts = 0;
      await boss.work<Record<string, never>, void>(queue, { pollingIntervalSeconds: 0.5 }, () => {
        attempts++;
        return attempts === 1 ? Promise.reject(new Error('controlled retry')) : Promise.resolve();
      });
      const id = await boss.send(queue, {});
      assert.ok(id);
      let completed = false;
      for (let attempt = 0; attempt < 60; attempt++) {
        const job = (await boss.findJobs(queue, { id }))[0];
        if (job?.state === 'completed') {
          assert.equal(job.retryCount, 1);
          completed = true;
          break;
        }
        await delay(250);
      }
      assert.equal(completed, true);
      assert.equal(attempts, 2);
      assert.equal(failures.length, 0);
    } finally {
      await boss.stop({ timeout: 3000 });
      await ddlBoss.start();
      await ddlBoss.deleteQueue(queue);
      await ddlBoss.stop();
      await owner.db.schema.dropSchema(schema).ifExists().cascade().execute();
      await runtime.close();
      await owner.close();
    }
  },
);
await test(
  'S3 connectivity and unique test object round-trip, native Sharp bounded decode',
  { timeout: 15000 },
  async () => {
    const storage = createStorage(config.storage);
    const object = { Bucket: config.storage.bucket, Key: 'test/' + randomUUID() + '.png' };
    try {
      await storage.checkConnectivity();
      const bytes = await sharp({
        create: { width: 2, height: 2, channels: 4, background: '#ffffff' },
      })
        .png()
        .toBuffer();
      await storage.client.send(
        new PutObjectCommand({ ...object, Body: bytes, ContentType: 'image/png' }),
      );
      const data = await storage.client.send(new GetObjectCommand(object));
      const received = await data.Body?.transformToByteArray();
      assert.ok(received);
      assert.deepEqual(Buffer.from(received), bytes);
      assert.equal((await sharp(received, { limitInputPixels: 16 }).metadata()).width, 2);
      await assert.rejects(sharp(Buffer.from('invalid'), { limitInputPixels: 16 }).toBuffer());
    } finally {
      await storage.client.send(new DeleteObjectCommand(object));
      storage.close();
    }
  },
);
