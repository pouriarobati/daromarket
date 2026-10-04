import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { loadSecurityConfig } from '../../config/security.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { readTransaction } from '../../foundation/transaction.js';
import { provisionReferences } from '../../workflows/provision.js';
import {
  normalizePersian,
  searchProductIds,
  searchSuggestions,
} from '../../modules/search/application.js';

await test(
  'search autocomplete returns bounded public Product/Category/Brand destinations only',
  { timeout: 30000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const security = loadSecurityConfig();
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const db = database.db;
    await provisionReferences(db, security.publicOrigin);

    const suffix = randomUUID().slice(0, 8);
    const productId = randomUUID();
    const categoryId = randomUUID();
    const brandId = randomUUID();
    const productRouteId = randomUUID();
    const categoryRouteId = randomUUID();
    const brandRouteId = randomUUID();

    try {
      const namespaceId = (
        await sql<{ id: string }>`
          select id from route_namespace order by created_at asc limit 1
        `.execute(db)
      ).rows[0]?.id;
      const generationId = (
        await sql<{ id: string }>`
          select active_generation_id id from search_control where scope_code='public'
        `.execute(db)
      ).rows[0]?.id;
      assert.ok(namespaceId);
      assert.ok(generationId);

      await sql`
        insert into brand(
          id,name,status,created_by_service_code,updated_by_service_code
        ) values(
          ${brandId},${'آزمایش برند ' + suffix},'active','integration','integration'
        )
      `.execute(db);
      await sql`
        insert into category(
          id,parent_id,name,position,status,created_by_service_code,updated_by_service_code
        ) values(
          ${categoryId},null,${'آزمایش دسته ' + suffix},900000,'active','integration','integration'
        )
      `.execute(db);
      await sql`
        insert into product(
          id,title,brand_id,status,sale_eligibility_status,active,
          created_by_service_code,updated_by_service_code
        ) values(
          ${productId},${'آزمایش محصول ' + suffix},${brandId},'published','approved',true,
          'integration','integration'
        )
      `.execute(db);

      await sql`
        insert into route_claim(
          id,namespace_id,normalized_path,original_path,kind,product_id,status,
          created_by_service_code,updated_by_service_code
        ) values(
          ${productRouteId},${namespaceId},${'/autocomplete-product-' + suffix + '/'},
          ${'/autocomplete-product-' + suffix + '/'},'product',${productId},'active',
          'integration','integration'
        )
      `.execute(db);
      await sql`
        insert into route_claim(
          id,namespace_id,normalized_path,original_path,kind,category_id,status,
          created_by_service_code,updated_by_service_code
        ) values(
          ${categoryRouteId},${namespaceId},${'/autocomplete-category-' + suffix + '/'},
          ${'/autocomplete-category-' + suffix + '/'},'category',${categoryId},'active',
          'integration','integration'
        )
      `.execute(db);
      await sql`
        insert into route_claim(
          id,namespace_id,normalized_path,original_path,kind,brand_id,status,
          created_by_service_code,updated_by_service_code
        ) values(
          ${brandRouteId},${namespaceId},${'/autocomplete-brand-' + suffix + '/'},
          ${'/autocomplete-brand-' + suffix + '/'},'brand',${brandId},'active',
          'integration','integration'
        )
      `.execute(db);

      const normalized = normalizePersian('آزمایش محصول ' + suffix);
      await sql`
        insert into search_document(
          generation_id,resource_kind,resource_id,source_revision_vector,
          title_normalized,terms_normalized,terms_alternate,document_vector,route_id,visible
        ) values(
          ${generationId},'product',${productId},'{}'::jsonb,
          ${normalized.primary},${normalized.primary},${normalized.alternate},
          to_tsvector('simple',${normalized.alternate}),${productRouteId},true
        )
      `.execute(db);

      const result = await readTransaction(db, (tx) => searchSuggestions(tx, 'آزمایش', 1));
      assert.equal(result.products.length, 1);
      assert.equal(result.categories.length, 1);
      assert.equal(result.brands.length, 1);
      assert.equal(result.products[0]?.id, productId);
      assert.equal(result.categories[0]?.id, categoryId);
      assert.equal(result.brands[0]?.id, brandId);
      for (const item of [...result.products, ...result.categories, ...result.brands]) {
        assert.deepEqual(Object.keys(item).sort(), ['id', 'label', 'path']);
        assert.match(item.path, /^\/autocomplete-/);
      }

      const typoQuery = 'آزماییش محصول ' + suffix;
      const typoSuggestions = await readTransaction(db, (tx) =>
        searchSuggestions(tx, typoQuery, 5),
      );
      assert.ok(typoSuggestions.products.some((item) => item.id === productId));

      const typoSearch = await readTransaction(db, (tx) => searchProductIds(tx, typoQuery, 1, 20));
      assert.ok(typoSearch.ids.includes(productId));

      const unrelated = await readTransaction(db, (tx) =>
        searchProductIds(tx, 'کاملا نامرتبط ' + randomUUID().slice(0, 8), 1, 20),
      );
      assert.equal(unrelated.ids.includes(productId), false);
    } finally {
      await sql`delete from search_document where resource_id=${productId}`.execute(db);
      await sql`
        delete from route_claim where id in (${productRouteId},${categoryRouteId},${brandRouteId})
      `.execute(db);
      await sql`delete from product where id=${productId}`.execute(db);
      await sql`delete from category where id=${categoryId}`.execute(db);
      await sql`delete from brand where id=${brandId}`.execute(db);
      await database.close();
    }
  },
);
