import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { DomainError } from '../../foundation/domain-error.js';
import { serviceActor } from '../../foundation/transaction.js';
import {
  deleteBanner,
  deleteBannerList,
  deleteCollection,
} from '../../modules/merchandising/application.js';

await test(
  'merchandising hard deletion removes rows, draft references and rule revisions in one transaction',
  { timeout: 30000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const db = database.db;
    const actor = serviceActor('integration.merchandising-delete');
    const templateId = randomUUID();
    const revisionId = randomUUID();
    const bannerId = randomUUID();
    const imageId = randomUUID();
    const listId = randomUUID();
    const collectionId = randomUUID();
    const consumerId = randomUUID();
    const ruleId = randomUUID();
    const rollback = new Error('ROLLBACK_FIXTURE');
    try {
      await assert.rejects(
        db.transaction().execute(async (tx) => {
          await sql`insert into home_template(
            id,code,draft_revision_id,created_by_service_code,updated_by_service_code
          ) values(${templateId},${'delete-test-' + templateId.slice(0, 8)},${revisionId},'integration','integration')`.execute(
            tx,
          );
          await sql`insert into home_template_revision(
            id,template_id,revision_number,state,created_by_service_code
          ) values(${revisionId},${templateId},1,'draft','integration')`.execute(tx);
          await sql`update home_template set draft_revision_id=${revisionId} where id=${templateId}`.execute(
            tx,
          );

          await sql`insert into media_asset(
            id,state,source_key,created_by_service_code,updated_by_service_code
          ) values(${imageId},'failed',${'delete-test-media/' + imageId},'integration','integration')`.execute(
            tx,
          );
          await sql`insert into merchandising_banner(
            id,admin_name,media_asset_id,created_by_service_code,updated_by_service_code
          ) values(${bannerId},'Permanent-delete fixture banner',${imageId},'integration','integration')`.execute(
            tx,
          );
          await sql`insert into media_retention_hold(
            id,asset_id,owner_type,owner_id,reason_code
          ) values(${randomUUID()},${imageId},'merchandising_banner',${bannerId},'active_reference')`.execute(
            tx,
          );
          await sql`insert into merchandising_banner_list(
            id,admin_name,status,created_by_service_code,updated_by_service_code
          ) values(${listId},'Permanent-delete fixture list','active','integration','integration')`.execute(
            tx,
          );
          await sql`insert into merchandising_banner_list_banner(banner_list_id,banner_id,position)
            values(${listId},${bannerId},0)`.execute(tx);
          const directSection = randomUUID();
          const listSection = randomUUID();
          await sql`insert into home_section(id,revision_id,section_type,position)
            values(${directSection},${revisionId},'banner',0)`.execute(tx);
          await sql`insert into home_section_banner(section_id,banner_id,position)
            values(${directSection},${bannerId},0)`.execute(tx);
          await sql`insert into home_section(
            id,revision_id,section_type,position,banner_list_id
          ) values(${listSection},${revisionId},'banner_list',1,${listId})`.execute(tx);

          assert.deepEqual(await deleteBanner(tx, actor, bannerId, '1', 'Test removal'), {
            deleted: true,
          });
          assert.equal(
            (
              await sql<{
                state: string;
              }>`select state from media_asset where id=${imageId}`.execute(tx)
            ).rows[0]?.state,
            'retiring',
          );
          assert.equal(
            (
              await sql<{
                state: string;
              }>`select state from media_cleanup_intent where asset_id=${imageId}`.execute(tx)
            ).rows[0]?.state,
            'pending',
          );
          assert.equal(
            (
              await sql<{
                n: string;
              }>`select count(*)::text n from merchandising_banner where id=${bannerId}`.execute(tx)
            ).rows[0]?.n,
            '0',
          );
          assert.equal(
            (
              await sql<{
                n: string;
              }>`select count(*)::text n from home_section where id=${directSection}`.execute(tx)
            ).rows[0]?.n,
            '0',
          );
          assert.equal(
            (
              await sql<{
                status: string;
              }>`select status from merchandising_banner_list where id=${listId}`.execute(tx)
            ).rows[0]?.status,
            'draft',
          );

          assert.deepEqual(await deleteBannerList(tx, actor, listId, '2', 'Test removal'), {
            deleted: true,
          });
          assert.equal(
            (
              await sql<{
                n: string;
              }>`select count(*)::text n from home_section where id=${listSection}`.execute(tx)
            ).rows[0]?.n,
            '0',
          );

          await sql`insert into product_collection(
            id,admin_name,created_by_service_code,updated_by_service_code
          ) values(${collectionId},'Permanent-delete fixture collection','integration','integration')`.execute(
            tx,
          );
          await sql`insert into product_collection(
            id,admin_name,created_by_service_code,updated_by_service_code
          ) values(${consumerId},'Fixture dependent collection','integration','integration')`.execute(
            tx,
          );
          await sql`insert into product_collection_collection(collection_id,source_collection_id)
            values(${consumerId},${collectionId})`.execute(tx);
          await assert.rejects(
            deleteCollection(tx, actor, collectionId, '1', 'Test removal'),
            (error: unknown) =>
              error instanceof DomainError &&
              error.code === 'Conflict' &&
              error.meta?.reasonCode === 'CollectionReferencedByContent',
          );
          await sql`delete from product_collection_collection
            where collection_id=${consumerId} and source_collection_id=${collectionId}`.execute(tx);
          const collectionSection = randomUUID();
          await sql`insert into home_section(
            id,revision_id,section_type,position,product_collection_id
          ) values(${collectionSection},${revisionId},'product_collection',2,${collectionId})`.execute(
            tx,
          );
          await sql`insert into merchandising_rule_revision(
            id,scope_type,scope_id,version,state,reason,created_by_service_code
          ) values(${ruleId},'product_collection',${collectionId},1,'draft','Fixture rule','integration')`.execute(
            tx,
          );
          assert.deepEqual(await deleteCollection(tx, actor, collectionId, '1', 'Test removal'), {
            deleted: true,
          });
          assert.equal(
            (
              await sql<{
                n: string;
              }>`select count(*)::text n from product_collection where id=${collectionId}`.execute(
                tx,
              )
            ).rows[0]?.n,
            '0',
          );
          assert.equal(
            (
              await sql<{
                n: string;
              }>`select count(*)::text n from merchandising_rule_revision where id=${ruleId}`.execute(
                tx,
              )
            ).rows[0]?.n,
            '0',
          );
          assert.equal(
            (
              await sql<{
                n: string;
              }>`select count(*)::text n from home_section where id=${collectionSection}`.execute(
                tx,
              )
            ).rows[0]?.n,
            '0',
          );
          throw rollback;
        }),
        (error: unknown) => error === rollback,
      );
    } finally {
      await database.close();
    }
  },
);
