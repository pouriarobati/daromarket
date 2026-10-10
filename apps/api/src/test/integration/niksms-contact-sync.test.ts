import test from 'node:test';
import assert from 'node:assert/strict';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { writeTransaction } from '../../foundation/transaction.js';
import { queueContactSync } from '../../modules/customer/niksms-directory.js';

await test('directory enqueue error does not abort outer transaction', async () => {
  const config = loadBackendConfig();
  assertTestDatabase(config.database, config.environment);
  const database = createDatabase(
    config.database,
    createLogger(config, 'tooling', () => {}),
  );
  try {
    const result = await writeTransaction(database.db, async (tx) => {
      await queueContactSync(tx, 'not-a-uuid');
      return sql<{ healthy: number }>`select 1 as healthy`.execute(tx);
    });
    assert.equal(result.rows[0]?.healthy, 1);
  } finally {
    await database.close();
  }
});
