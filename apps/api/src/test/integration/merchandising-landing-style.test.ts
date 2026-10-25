import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { serviceActor } from '../../foundation/transaction.js';
import { createLanding, updateLanding } from '../../modules/merchandising/application.js';

await test(
  'landing display style is persisted on update and preserved by unrelated patches',
  { timeout: 30000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const id = randomUUID();
    const rollback = new Error('ROLLBACK_LANDING_STYLE_FIXTURE');
    const actor = serviceActor('integration.landing-style');
    try {
      await assert.rejects(
        database.db.transaction().execute(async (tx) => {
          await sql`insert into merchandising_landing(
            id,admin_name,display_style,created_by_service_code,updated_by_service_code
          ) values(${id},'Style fixture','default','integration','integration')`.execute(tx);

          const changed = await updateLanding(tx, actor, id, '1', {
            displayStyle: 'goal_grid',
          });
          assert.equal(changed.displayStyle, 'goal_grid');
          assert.equal(changed.version, '2');

          const subsequent = await updateLanding(
            tx,
            serviceActor('integration.landing-style'),
            id,
            '2',
            { displayName: 'Title only' },
          );
          assert.equal(subsequent.displayStyle, 'goal_grid');
          assert.equal(subsequent.displayName, 'Title only');
          assert.equal(
            (
              await sql<{
                display_style: string;
              }>`select display_style from merchandising_landing where id=${id}`.execute(tx)
            ).rows[0]?.display_style,
            'goal_grid',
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

await test(
  'landing items accept active subcategory targets with ready media',
  { timeout: 30000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const rootId = randomUUID();
    const subcategoryId = randomUUID();
    const mediaId = randomUUID();
    const rollback = new Error('ROLLBACK_LANDING_SUBCATEGORY_FIXTURE');
    try {
      await assert.rejects(
        database.db.transaction().execute(async (tx) => {
          await sql`insert into category(
            id,name,position,status,created_by_service_code,updated_by_service_code
          ) values(${rootId},'Root fixture',0,'active','integration','integration')`.execute(tx);
          await sql`insert into category(
            id,parent_id,name,position,status,created_by_service_code,updated_by_service_code
          ) values(${subcategoryId},${rootId},'Subcategory fixture',0,'active','integration','integration')`.execute(
            tx,
          );
          await sql`insert into media_asset(
            id,state,source_key,source_sha256,source_version,manifest_version,width_px,height_px,
            created_by_service_code,updated_by_service_code
          ) values(${mediaId},'ready',${'landing-subcategory/' + mediaId},
            decode(${'0'.repeat(64)},'hex'),'fixture-v1',1,100,100,'integration','integration')`.execute(
            tx,
          );

          const landing = await createLanding(tx, serviceActor('integration.landing-subcategory'), {
            adminName: 'Subcategory landing fixture',
            displayStyle: 'circle_rail',
            items: [
              {
                targetType: 'subcategory',
                targetId: subcategoryId,
                mediaAssetId: mediaId,
                title: 'Subcategory fixture',
              },
            ],
          });
          assert.equal(landing.items.length, 1);
          assert.equal(landing.items[0]?.targetType, 'subcategory');
          assert.equal(landing.items[0]?.targetId, subcategoryId);
          throw rollback;
        }),
        (error: unknown) => error === rollback,
      );
    } finally {
      await database.close();
    }
  },
);
