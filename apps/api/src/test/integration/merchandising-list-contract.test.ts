import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { ajv, canonicalResponse, refs, spec } from '../../http/commerce-contract.js';
import {
  bannerListItem,
  getBanner,
  landingListItems,
} from '../../modules/merchandising/application.js';

function pageValidator(path: string) {
  const operation = spec.paths[path]?.['get'];
  assert.ok(operation);
  const schema = operation.responses['200']?.content?.['application/json']?.schema;
  assert.ok(schema);
  return ajv.compile(refs(schema) as Record<string, unknown>);
}

await test(
  'admin banner and landing lists satisfy their exact response contracts',
  { timeout: 30000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const bannerId = randomUUID();
    const landingId = randomUUID();
    const otherLandingId = randomUUID();
    const rollback = new Error('ROLLBACK_MERCHANDISING_LIST_CONTRACT_FIXTURE');
    try {
      await assert.rejects(
        database.db.transaction().execute(async (tx) => {
          await sql`insert into merchandising_banner(
            id,admin_name,open_in_new_tab,created_by_service_code,updated_by_service_code
          ) values(${bannerId},'Banner list contract fixture',true,'integration','integration')`.execute(
            tx,
          );
          await sql`insert into merchandising_landing(
            id,admin_name,subtitle,display_name,created_by_service_code,updated_by_service_code
          ) values(${landingId},'Landing list contract fixture','Legacy subtitle',
            'Landing display name','integration','integration')`.execute(tx);
          await sql`insert into merchandising_landing(
            id,admin_name,created_by_service_code,updated_by_service_code
          ) values(${otherLandingId},'Second landing fixture','integration','integration')`.execute(
            tx,
          );

          const pageInfo = { nextCursor: null, hasNextPage: false };
          const banner = bannerListItem(await getBanner(tx, bannerId), null);
          assert.equal(banner.mobileMediaAssetId, null);
          assert.equal(Object.hasOwn(banner, 'openInNewTab'), false);
          const validateBanners = pageValidator('/api/v1/admin/merchandising/banners');
          assert.equal(
            validateBanners(canonicalResponse({ items: [banner], pageInfo })),
            true,
            JSON.stringify(validateBanners.errors),
          );

          const landings = await landingListItems(tx, [otherLandingId, landingId]);
          assert.deepEqual(
            landings.map((item) => item.id),
            [otherLandingId, landingId],
          );
          assert.equal(landings[1]?.version, '1');
          assert.equal(landings[1]?.subtitle, 'Legacy subtitle');
          assert.equal(landings[1]?.mediaAssetId, null);
          assert.equal(landings[1]?.itemCount, 0);
          assert.ok(landings[1]?.createdAt);
          const validateLandings = pageValidator('/api/v1/admin/merchandising/landings');
          assert.equal(
            validateLandings(canonicalResponse({ items: landings, pageInfo })),
            true,
            JSON.stringify(validateLandings.errors),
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
