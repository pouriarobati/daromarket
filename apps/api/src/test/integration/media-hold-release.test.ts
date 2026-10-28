import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';

await test('runtime releases mutable media holds without a direct DELETE grant', async () => {
  const config = loadBackendConfig();
  assertTestDatabase(config.database, config.environment);
  const database = createDatabase(
    config.database,
    createLogger(config, 'tooling', () => {}),
  );
  const assetId = randomUUID();
  const ownerId = randomUUID();
  const mobileOwnerId = randomUUID();
  const protectedOwnerId = randomUUID();
  const rollback = new Error('rollback media-hold-release fixture');

  try {
    await assert.rejects(
      database.db.transaction().execute(async (tx) => {
        const privilege = await sql<{ canDelete: boolean }>`
          select has_table_privilege(current_user,'media_retention_hold','DELETE') "canDelete"
        `.execute(tx);
        assert.equal(privilege.rows[0]?.canDelete, false);

        await sql`insert into media_asset(
          id,state,source_key,created_by_service_code,updated_by_service_code
        ) values(
          ${assetId},'upload_pending',${'media-hold-release-' + assetId},'test','test'
        )`.execute(tx);
        await sql`insert into media_retention_hold(
          id,asset_id,owner_type,owner_id,reason_code
        ) values
          (${randomUUID()},${assetId},'merchandising_banner',${ownerId},'merchandising.active_reference'),
          (${randomUUID()},${assetId},'merchandising_banner_mobile',${mobileOwnerId},'merchandising.active_reference'),
          (${randomUUID()},${assetId},'unrelated_immutable_hold',${protectedOwnerId},'test.protected')
        `.execute(tx);

        const result = await sql<{ removed: number }>`
          select release_media_retention_hold(
            ${assetId}::uuid,'merchandising_banner',${ownerId}::uuid
          ) removed
        `.execute(tx);
        assert.equal(result.rows[0]?.removed, 1);
        const mobileResult = await sql<{ removed: number }>`
          select release_media_retention_hold(
            ${assetId}::uuid,'merchandising_banner_mobile',${mobileOwnerId}::uuid
          ) removed
        `.execute(tx);
        assert.equal(mobileResult.rows[0]?.removed, 1);

        const holds = await sql<{ owner_type: string }>`
          select owner_type from media_retention_hold where asset_id=${assetId}
        `.execute(tx);
        assert.deepEqual(
          holds.rows.map((row) => row.owner_type),
          ['unrelated_immutable_hold'],
        );

        throw rollback;
      }),
      (error: unknown) => error === rollback,
    );
  } finally {
    await database.close();
  }
});
