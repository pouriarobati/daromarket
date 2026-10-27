import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { cursorCodec } from '../../foundation/cursor.js';
import { createLogger } from '../../foundation/logging.js';
import { readTransaction } from '../../foundation/transaction.js';
import { seoHealthPage } from '../../modules/seo/health.js';

await test(
  'SEO health reports authoritative route, indexability, sitemap and migration anomalies',
  { timeout: 30_000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);
    const namespaceId = randomUUID();
    const unhealthyProductId = randomUUID();
    const unhealthyRouteId = randomUUID();
    const unhealthyMetadataId = randomUUID();
    const metadataMissingProductId = randomUUID();
    const metadataMissingRouteId = randomUUID();
    const suffix = randomUUID().slice(0, 8);
    const unhealthyPath = '/product-category/seo-health-' + suffix + '/';
    const metadataMissingPath = '/product/seo-health-metadata-' + suffix + '/';

    t.after(async () => {
      await sql`delete from seo_metadata where route_id in (${unhealthyRouteId},${metadataMissingRouteId})`.execute(
        database.db,
      );
      await sql`delete from route_claim where id in (${unhealthyRouteId},${metadataMissingRouteId})`.execute(
        database.db,
      );
      await sql`delete from route_namespace where id=${namespaceId}`.execute(database.db);
      await sql`delete from product where id in (${unhealthyProductId},${metadataMissingProductId})`.execute(
        database.db,
      );
      await database.close();
    });

    await sql`
      insert into product(
        id,title,status,active,created_by_service_code,updated_by_service_code
      ) values
        (${unhealthyProductId},${'SEO unhealthy ' + suffix},'draft',false,'seo-health-test','seo-health-test'),
        (${metadataMissingProductId},${'SEO metadata missing ' + suffix},'draft',true,'seo-health-test','seo-health-test')
    `.execute(database.db);
    await sql`
      insert into route_namespace(id,host_scope,locale,normalization_version)
      values(${namespaceId},${'https://seo-health-' + suffix + '.test'},'fa','route-path-v1')
    `.execute(database.db);
    await sql`
      insert into route_claim(
        id,namespace_id,normalized_path,original_path,kind,product_id,status,
        created_by_service_code,updated_by_service_code
      ) values
        (
          ${unhealthyRouteId},${namespaceId},${unhealthyPath},${unhealthyPath},'product',
          ${unhealthyProductId},'active','seo-health-test','seo-health-test'
        ),
        (
          ${metadataMissingRouteId},${namespaceId},${metadataMissingPath},${metadataMissingPath},'product',
          ${metadataMissingProductId},'active','seo-health-test','seo-health-test'
        )
    `.execute(database.db);
    await sql`
      insert into seo_metadata(
        id,route_id,title,description,indexable,canonical_mode,
        created_by_service_code,updated_by_service_code
      ) values(
        ${unhealthyMetadataId},${unhealthyRouteId},null,null,true,'self',
        'seo-health-test','seo-health-test'
      )
    `.execute(database.db);

    const codec = cursorCodec(Buffer.alloc(32, 9), 'seo-health-test');
    const unhealthyPage = await readTransaction(database.db, (tx) =>
      seoHealthPage(tx, { q: unhealthyPath, limit: 25, issue: 'all', kind: 'product' }, codec),
    );

    assert.equal(unhealthyPage.items.length, 1);
    const unhealthy = unhealthyPage.items[0]!;
    assert.equal(unhealthy.routeId, unhealthyRouteId);
    assert.equal(unhealthy.ownerActive, false);
    assert.equal(unhealthy.indexable, true);
    assert.deepEqual(unhealthy.issues.sort(), [
      'indexability_visibility_mismatch',
      'migration_path_mismatch',
      'missing_description',
      'missing_title',
      'orphan_owner_route',
      'sitemap_excluded_indexable',
    ]);
    assert.ok(unhealthyPage.summary.indexabilityMismatches >= 1);
    assert.ok(unhealthyPage.summary.orphanOwnerRoutes >= 1);
    assert.ok(unhealthyPage.summary.sitemapInconsistencies >= 1);
    assert.ok(unhealthyPage.summary.migrationExceptions >= 1);

    const missingMetadataPage = await readTransaction(database.db, (tx) =>
      seoHealthPage(
        tx,
        { q: metadataMissingPath, limit: 25, issue: 'missing_metadata', kind: 'product' },
        cursorCodec(Buffer.alloc(32, 9), 'seo-health-metadata-test'),
      ),
    );
    assert.equal(missingMetadataPage.items.length, 1);
    assert.equal(missingMetadataPage.items[0]?.routeId, metadataMissingRouteId);
    assert.ok(missingMetadataPage.items[0]?.issues.includes('missing_metadata'));
    assert.ok(missingMetadataPage.items[0]?.issues.includes('missing_title'));
    assert.ok(missingMetadataPage.items[0]?.issues.includes('missing_description'));
    assert.equal(missingMetadataPage.pageInfo.hasNextPage, false);
  },
);

await test(
  'SEO health excludes missing manual overrides from default technical failures',
  { timeout: 30_000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);
    const namespaceId = randomUUID();
    const productId = randomUUID();
    const routeId = randomUUID();
    const metadataId = randomUUID();
    const suffix = randomUUID().slice(0, 8);
    const path = '/product/seo-editorial-' + suffix + '/';

    t.after(async () => {
      await sql`delete from seo_metadata where route_id=${routeId}`.execute(database.db);
      await sql`delete from route_claim where id=${routeId}`.execute(database.db);
      await sql`delete from route_namespace where id=${namespaceId}`.execute(database.db);
      await sql`delete from product where id=${productId}`.execute(database.db);
      await database.close();
    });

    await sql`
      insert into product(id,title,status,active,created_by_service_code,updated_by_service_code)
      values(${productId},'SEO editorial only','draft',true,'seo-health-test','seo-health-test')
    `.execute(database.db);
    await sql`
      insert into route_namespace(id,host_scope,locale,normalization_version)
      values(${namespaceId},${'https://seo-editorial-' + suffix + '.test'},'fa','route-path-v1')
    `.execute(database.db);
    await sql`
      insert into route_claim(
        id,namespace_id,normalized_path,original_path,kind,product_id,status,
        created_by_service_code,updated_by_service_code
      ) values(
        ${routeId},${namespaceId},${path},${path},'product',${productId},'active',
        'seo-health-test','seo-health-test'
      )
    `.execute(database.db);
    await sql`
      insert into seo_metadata(
        id,route_id,title,description,indexable,canonical_mode,
        created_by_service_code,updated_by_service_code
      ) values(
        ${metadataId},${routeId},null,null,true,'self','seo-health-test','seo-health-test'
      )
    `.execute(database.db);

    const codec = cursorCodec(Buffer.alloc(32, 9), 'seo-editorial-test');
    const technical = await readTransaction(database.db, (tx) =>
      seoHealthPage(tx, { q: path, limit: 25, issue: 'all', kind: 'product' }, codec),
    );
    assert.equal(technical.items.length, 0);
    assert.ok(technical.summary.missingTitle >= 1);
    assert.ok(technical.summary.missingDescription >= 1);

    const editorial = await readTransaction(database.db, (tx) =>
      seoHealthPage(tx, { q: path, limit: 25, issue: 'missing_title', kind: 'product' }, codec),
    );
    assert.equal(editorial.items.length, 1);
    assert.equal(editorial.items[0]?.routeId, routeId);
    assert.deepEqual(editorial.items[0]?.issues.sort(), ['missing_description', 'missing_title']);
  },
);
