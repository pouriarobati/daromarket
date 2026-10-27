import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { DomainError } from '../../foundation/domain-error.js';
import { serviceActor } from '../../foundation/transaction.js';
import { getCollection, updateCollection } from '../../modules/merchandising/application.js';

await test(
  'collection unified save updates metadata and selection atomically',
  { timeout: 30000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const actor = serviceActor('integration.collection-unified-save');
    const id = randomUUID();
    const brandId = randomUUID();
    const missingProductId = randomUUID();
    const rollback = new Error('ROLLBACK_COLLECTION_UNIFIED_SAVE_FIXTURE');
    try {
      await assert.rejects(
        database.db.transaction().execute(async (tx) => {
          await sql`insert into brand(
            id,name,status,created_by_service_code,updated_by_service_code
          ) values(${brandId},'Unified save brand','active','integration','integration')`.execute(
            tx,
          );
          await sql`insert into product_collection(
            id,admin_name,created_by_service_code,updated_by_service_code
          ) values(${id},'Original collection name','integration','integration')`.execute(tx);

          const selection = {
            productIds: [],
            brandIds: [brandId],
            categoryIds: [],
            collectionIds: [],
            searchQueries: [],
          };
          const saved = await updateCollection(tx, actor, id, '1', {
            adminName: 'Updated collection name',
            displayName: 'Updated display name',
            selection,
          });
          assert.equal(saved.adminName, 'Updated collection name');
          assert.equal(saved.displayName, 'Updated display name');
          assert.deepEqual(saved.brandIds, [brandId]);
          assert.equal(saved.version, '3');

          await sql`savepoint invalid_selection`.execute(tx);
          await assert.rejects(
            updateCollection(
              tx,
              serviceActor('integration.collection-unified-save-invalid'),
              id,
              saved.version,
              {
                adminName: 'This must roll back',
                selection: { ...selection, productIds: [missingProductId] },
              },
            ),
            (error: unknown) => error instanceof DomainError && error.code === 'ResourceNotFound',
          );
          // The HTTP transaction rolls back on the propagated error; a savepoint
          // lets this fixture verify the same behavior without losing its setup.
          await sql`rollback to savepoint invalid_selection`.execute(tx);
          await sql`release savepoint invalid_selection`.execute(tx);
          const afterFailure = await getCollection(tx, id);
          assert.equal(afterFailure.adminName, saved.adminName);
          assert.equal(afterFailure.version, saved.version);
          assert.deepEqual(afterFailure.brandIds, [brandId]);
          throw rollback;
        }),
        (error: unknown) => error === rollback,
      );
    } finally {
      await database.close();
    }
  },
);
