// Verify legacy local banner reprocessing resolves to banner-image-v1.
// Uses an explicit active banner media UUID and rolls back every database write.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { localEnvironment } from '../foundation/process.mjs';
import { loadBackendConfig } from '../../apps/api/dist/config/environment.js';
import { createDatabase } from '../../apps/api/dist/foundation/database.js';
import { requestReprocess } from '../../apps/api/dist/modules/media/application.js';

const assetId = process.argv[2];
if (!/^[0-9a-f-]{36}$/i.test(assetId ?? ''))
  throw new Error('Pass an explicit local banner media UUID');
const config = loadBackendConfig(await localEnvironment('api'));
const databaseUrl = new URL(config.database.url);
if (
  config.environment !== 'development' ||
  databaseUrl.pathname !== '/daromarket' ||
  !['localhost', '127.0.0.1'].includes(databaseUrl.hostname)
)
  throw new Error('Only the loopback development database is allowed');

const database = createDatabase(config.database, () => {});
const db = database.db;
try {
  const before = await db
    .selectFrom('media_asset')
    .select(['id', 'version', 'state'])
    .where('id', '=', assetId)
    .executeTakeFirstOrThrow();
  assert.equal(before.state, 'ready');
  const banner = await db
    .selectFrom('merchandising_banner')
    .select('id')
    .where('media_asset_id', '=', assetId)
    .where('status', 'in', ['active', 'draft'])
    .executeTakeFirstOrThrow();
  assert.ok(banner.id);
  const wide = await db
    .selectFrom('media_derivative')
    .select('id')
    .where('asset_id', '=', assetId)
    .where('profile_code', 'like', 'home-wide-%')
    .executeTakeFirstOrThrow();
  assert.ok(wide.id);

  const rollback = new Error('INTENTIONAL_QA_ROLLBACK');
  try {
    await db.transaction().execute(async (tx) => {
      const result = await requestReprocess(
        tx,
        {
          principalId: null,
          serviceCode: 'media.qa',
          operationId: randomUUID(),
          requestId: randomUUID(),
        },
        assetId,
        before.version,
      );
      assert.equal(
        result.state,
        'quarantined',
        'Legacy banner should enqueue a new wide-profile attempt',
      );
      throw rollback;
    });
    throw new Error('The isolated transaction unexpectedly committed');
  } catch (error) {
    if (error !== rollback) throw error;
  }
  const after = await db
    .selectFrom('media_asset')
    .select(['version', 'state'])
    .where('id', '=', assetId)
    .executeTakeFirstOrThrow();
  assert.deepEqual(after, { version: before.version, state: 'ready' });
  console.log(
    JSON.stringify({ assetId, selected: 'banner-image-v1', rolledBack: true, status: 'PASS' }),
  );
} finally {
  await database.close();
}
