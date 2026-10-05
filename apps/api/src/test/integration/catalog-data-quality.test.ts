import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { cursorCodec } from '../../foundation/cursor.js';
import { createLogger } from '../../foundation/logging.js';
import { readTransaction } from '../../foundation/transaction.js';
import { catalogQualityPage } from '../../modules/catalog/quality.js';

await test(
  'catalog data quality exposes bounded product gaps without mutating catalog state',
  { timeout: 30_000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);
    const productId = randomUUID();
    const title = 'Quality integration ' + productId;

    t.after(async () => {
      await sql`delete from product where id=${productId}`.execute(database.db);
      await database.close();
    });

    await sql`
      insert into product(
        id,title,status,active,created_by_service_code,updated_by_service_code
      ) values(
        ${productId},${title},'draft',true,'quality-test','quality-test'
      )
    `.execute(database.db);

    const page = await readTransaction(database.db, (tx) =>
      catalogQualityPage(
        tx,
        { q: title, limit: 25, issue: 'all' },
        cursorCodec(Buffer.alloc(32, 7), 'quality-test'),
      ),
    );

    assert.equal(page.items.length, 1);
    assert.equal(page.items[0]?.productId, productId);
    assert.deepEqual(page.items[0]?.issues.sort(), [
      'missing_brand',
      'missing_category',
      'missing_description',
      'missing_enabled_sku',
      'missing_primary_media',
      'missing_seo_route',
    ]);
    assert.equal(page.items[0]?.qualityScore, 0);
    assert.equal(page.items[0]?.scoreVersion, 'product-readiness-v1');
    assert.equal(page.items[0]?.scoreChecks.length, 8);
    assert.ok(page.items[0]?.scoreChecks.every((check) => !check.passed));
    assert.ok(page.summary.productsWithIssues >= 1);
    assert.ok(page.summary.missingBrand >= 1);
    assert.ok(page.summary.missingDescription >= 1);
    assert.ok(page.summary.averageQualityScore >= 0 && page.summary.averageQualityScore <= 100);
    assert.equal(page.pageInfo.hasNextPage, false);

    const skuFiltered = await readTransaction(database.db, (tx) =>
      catalogQualityPage(
        tx,
        { q: title, limit: 25, issue: 'missing_enabled_sku' },
        cursorCodec(Buffer.alloc(32, 7), 'quality-filter-test'),
      ),
    );
    assert.equal(skuFiltered.items[0]?.productId, productId);
  },
);
