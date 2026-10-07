import pg from 'pg';
import { Kysely, PostgresDialect } from 'kysely';
import queuePackage from 'pg-boss/package.json' with { type: 'json' };
import type { DatabaseConfig } from '../config/environment.js';
import type { Logger } from './logging.js';
export function connectionOptions(config: DatabaseConfig) {
  return {
    connectionString: config.url,
    max: config.poolMax,
    connectionTimeoutMillis: 2000,
    idleTimeoutMillis: 10000,
    statement_timeout: 2000,
    query_timeout: 2500,
    ssl:
      config.tls === 'disable'
        ? false
        : { rejectUnauthorized: true, ...(config.ca ? { ca: config.ca } : {}) },
    application_name: 'daromarket-foundation',
  };
}
export function createDatabase(
  config: DatabaseConfig,
  logger: Logger,
  onQuery?: (durationMs: number, query?: { sql: string; parameters: readonly unknown[] }) => void,
) {
  const pool = new pg.Pool(connectionOptions(config));
  pool.on('error', () => {
    logger('error', 'DependencyUnavailable', { code: 'DatabaseUnavailable' });
  });
  const db = new Kysely<Record<string, never>>({
    dialect: new PostgresDialect({ pool }),
    ...(onQuery
      ? {
          log: (event) =>
            onQuery(event.queryDurationMillis, {
              sql: event.query.sql,
              parameters: event.query.parameters,
            }),
        }
      : {}),
  });
  async function checkReadiness(): Promise<void> {
    const result = await pool.query<{
      serverVersion: number;
      queueVersion: number;
      trigram: boolean;
    }>(
      `select current_setting('server_version_num')::int as "serverVersion", (select version from pgboss.version limit 1) as "queueVersion", exists(select 1 from pg_extension where extname='pg_trgm') as trigram`,
    );
    const row = result.rows[0];
    if (
      !row ||
      row.serverVersion < 180000 ||
      row.serverVersion >= 190000 ||
      row.queueVersion !== queuePackage.pgboss.schema ||
      !row.trigram
    )
      throw new Error('Incompatible foundation schema');
  }
  return { pool, db, checkReadiness, close: () => db.destroy() };
}
