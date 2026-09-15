import { PgBoss } from 'pg-boss';
import type { DatabaseConfig } from '../config/environment.js';
import { connectionOptions } from './database.js';
import type { Logger } from './logging.js';
export function createQueueRuntime(config: DatabaseConfig, logger: Logger) {
  const boss = new PgBoss({
    ...connectionOptions(config),
    max: 2,
    schema: 'pgboss',
    migrate: false,
    createSchema: false,
    supervise: false,
    schedule: false,
  });
  boss.on('error', () => {
    logger('error', 'QueueError', { code: 'QueueUnavailable' });
  });
  return boss;
}
export async function prepareQueueSchema(config: DatabaseConfig): Promise<void> {
  const boss = new PgBoss({
    ...connectionOptions(config),
    max: 1,
    schema: 'pgboss',
    migrate: true,
    supervise: false,
    schedule: false,
  });
  let failed = false;
  boss.on('error', () => {
    failed = true;
  });
  try {
    await boss.start();
    await boss.createQueue('product-slice');
  } finally {
    await boss.stop();
  }
  if (failed) throw new Error('Queue schema preparation failed');
}
