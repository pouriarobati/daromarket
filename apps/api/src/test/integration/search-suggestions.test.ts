import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import {
  loadBackendConfig,
  readDatabaseConfig,
  assertTestDatabase,
} from '../../config/environment.js';
import { loadSecurityConfig } from '../../config/security.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { readTransaction } from '../../foundation/transaction.js';
import { provisionReferences } from '../../workflows/provision.js';
import {
  normalizePersian,
  searchProductIds,
  searchSuggestions,
  topSearchKeywords,
} from '../../modules/search/application.js';

await test(
  'search autocomplete returns bounded public Product/Category/Brand destinations only',
  { timeout: 30000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const security = loadSecurityConfig();
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);
    const fixtureConfig = readDatabaseConfig(process.env, true);
    assertTestDatabase(fixtureConfig, config.environment, true);
    const fixtureDatabase = createDatabase(fixtureConfig, logger);
    const db = database.db;
    const fixtureDb = fixtureDatabase.db;
    await provisionReferences(db, security.publicOrigin);

    const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
    const uniqueTerm = 'دآروتست' + suffix;
    const plainTerm = 'داروتست' + suffix;
    const typoTerm = 'دآروتستت' + suffix;
    const productId = randomUUID();
    const inStockProductId = randomUUID();
    const inStockSkuId = randomUUID();
    const inStockAccountId = randomUUID();
    const inStockRouteId = randomUUID();
    const categoryId = randomUUID();
    const categoryPosition = 1_500_000 + (Number.parseInt(suffix, 16) % 1_000_000_000);
    const brandId = randomUUID();
    const productRouteId = randomUUID();
    const categoryRouteId = randomUUID();
    const brandRouteId = randomUUID();
    const skuId = randomUUID();
    const timelineId = randomUUID();
    const revisionId = randomUUID();
    const periodId = randomUUID();
    const promotionId = randomUUID();

    try {
      const namespaceId = (
        await sql<{ id: string }>`
          select id from route_namespace order by created_at asc limit 1
        `.execute(fixtureDb)
      ).rows[0]?.id;
      const generationId = (
        await sql<{ id: string }>`
          select active_generation_id id from search_control where scope_code='public'
        `.execute(fixtureDb)
      ).rows[0]?.id;
      const principalId = (
        await sql<{
          id: string;
        }>`select id from identity_principal order by created_at limit 1`.execute(db)
      ).rows[0]?.id;
      const moneyUnitId = (
        await sql<{ id: string }>`select id from money_unit order by recorded_at limit 1`.execute(
          fixtureDb,
        )
      ).rows[0]?.id;
      assert.ok(namespaceId);
      assert.ok(generationId);
      assert.ok(principalId);
      assert.ok(moneyUnitId);
      const stockLocationId = (
        await sql<{
          id: string;
        }>`select id from stock_location where status='active' limit 1`.execute(fixtureDb)
      ).rows[0]?.id;
      assert.ok(stockLocationId);

      await sql`
        insert into brand(
          id,name,status,created_by_service_code,updated_by_service_code
        ) values(
          ${brandId},${uniqueTerm + ' برند'},'active','integration','integration'
        )
      `.execute(fixtureDb);
      await sql`
        insert into category(
          id,parent_id,name,position,status,created_by_service_code,updated_by_service_code
        ) values(
          ${categoryId},null,${uniqueTerm + ' دسته'},${categoryPosition},'active','integration','integration'
        )
      `.execute(fixtureDb);
      await sql`
        insert into product(
          id,title,brand_id,status,sale_eligibility_status,active,
          created_by_service_code,updated_by_service_code
        ) values(
          ${productId},${uniqueTerm + ' محصول ژق' + suffix},${brandId},'published','approved',true,
          'integration','integration'
        )
      `.execute(fixtureDb);

      await sql`
        insert into sku(
          id,product_id,option_signature,code,status,
          created_by_service_code,updated_by_service_code
        ) values(
          ${skuId},${productId},'',${'SEARCH-' + suffix},'enabled','integration','integration'
        )
      `.execute(fixtureDb);
      await sql`
        insert into price_timeline(id,sku_id,money_unit_id,created_by,updated_by)
        values(${timelineId},${skuId},${moneyUnitId},${principalId},${principalId})
      `.execute(fixtureDb);
      await sql`
        insert into price_revision(
          id,timeline_id,revision_number,reason,finance_policy_version,
          actor_principal_id,operation_id,request_id
        ) values(
          ${revisionId},${timelineId},1,'search promotion integration','consumer-price-v1',
          ${principalId},${randomUUID()},${randomUUID()}
        )
      `.execute(fixtureDb);
      await sql`update price_timeline set selected_revision_id=${revisionId} where id=${timelineId}`.execute(
        fixtureDb,
      );
      await sql`
        insert into price_period(
          id,revision_id,valid_from,valid_to,selling_minor,comparison_minor,
          input_selling_text,input_selling_unit,input_comparison_text,input_comparison_unit,
          rounding_policy_version
        ) values(
          ${periodId},${revisionId},now()-interval '1 day',null,200000,null,
          '20000','toman',null,null,'consumer-price-v1'
        )
      `.execute(fixtureDb);
      await sql`
        insert into promotion_campaign(
          id,campaign_type,name,status,effect_type,percentage_bps,fixed_minor,
          starts_at,ends_at,retired_at,created_by,updated_by
        ) values(
          ${promotionId},'darotime','Search effective price','active','fixed_amount',null,50000,
          now()-interval '1 day',now()+interval '1 day',null,${principalId},${principalId}
        )
      `.execute(fixtureDb);
      await sql`
        insert into promotion_campaign_sku(promotion_id,sku_id,assigned_by)
        values(${promotionId},${skuId},${principalId})
      `.execute(fixtureDb);

      await sql`
        insert into route_claim(
          id,namespace_id,normalized_path,original_path,kind,product_id,status,
          created_by_service_code,updated_by_service_code
        ) values(
          ${productRouteId},${namespaceId},${'/autocomplete-product-' + suffix + '/'},
          ${'/autocomplete-product-' + suffix + '/'},'product',${productId},'active',
          'integration','integration'
        )
      `.execute(fixtureDb);
      await sql`
        insert into route_claim(
          id,namespace_id,normalized_path,original_path,kind,category_id,status,
          created_by_service_code,updated_by_service_code
        ) values(
          ${categoryRouteId},${namespaceId},${'/autocomplete-category-' + suffix + '/'},
          ${'/autocomplete-category-' + suffix + '/'},'category',${categoryId},'active',
          'integration','integration'
        )
      `.execute(fixtureDb);
      await sql`
        insert into route_claim(
          id,namespace_id,normalized_path,original_path,kind,brand_id,status,
          created_by_service_code,updated_by_service_code
        ) values(
          ${brandRouteId},${namespaceId},${'/autocomplete-brand-' + suffix + '/'},
          ${'/autocomplete-brand-' + suffix + '/'},'brand',${brandId},'active',
          'integration','integration'
        )
      `.execute(fixtureDb);

      const normalized = normalizePersian(uniqueTerm + ' محصول ژق' + suffix);
      await sql`
        insert into search_document(
          generation_id,resource_kind,resource_id,source_revision_vector,
          title_normalized,terms_normalized,terms_alternate,document_vector,route_id,visible
        ) values(
          ${generationId},'product',${productId},'{}'::jsonb,
          ${normalized.primary},${normalized.primary},${normalized.alternate},
          to_tsvector('simple',${normalized.alternate}),${productRouteId},true
        )
      `.execute(fixtureDb);

      const result = await readTransaction(db, (tx) => searchSuggestions(tx, uniqueTerm, 1));
      const topKeywords = await readTransaction(db, (tx) => topSearchKeywords(tx));
      assert.ok(topKeywords.keywords.length <= 8);
      assert.ok(topKeywords.keywords.every((keyword) => keyword.length >= 2));
      assert.ok(result.keywords.length > 0);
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

      // The source/projected title contains آ, while user queries can use ا.
      // Assertions cover all three suggestion kinds plus the full PLP retrieval path.
      const unaccentedSuggestions = await readTransaction(db, (tx) =>
        searchSuggestions(tx, plainTerm, 5),
      );
      assert.ok(unaccentedSuggestions.products.some((item) => item.id === productId));
      assert.ok(unaccentedSuggestions.categories.some((item) => item.id === categoryId));
      assert.ok(unaccentedSuggestions.brands.some((item) => item.id === brandId));
      const unaccentedSearch = await readTransaction(db, (tx) =>
        searchProductIds(tx, plainTerm + ' محصول', 1, 20),
      );
      assert.ok(unaccentedSearch.ids.includes(productId));
      const diacriticSuggestions = await readTransaction(db, (tx) =>
        searchSuggestions(tx, 'دَاروتست' + suffix, 5),
      );
      assert.ok(diacriticSuggestions.products.some((item) => item.id === productId));

      const typoQuery = typoTerm + ' محصول';
      const typoSuggestions = await readTransaction(db, (tx) =>
        searchSuggestions(tx, typoQuery, 5),
      );
      assert.ok(typoSuggestions.products.some((item) => item.id === productId));

      const typoSearch = await readTransaction(db, (tx) => searchProductIds(tx, typoQuery, 1, 20));
      assert.ok(typoSearch.ids.includes(productId));

      // Interior token prefix from two characters must be discoverable.
      const shortTokenResults = await readTransaction(db, (tx) =>
        searchProductIds(tx, 'ژق', 1, 100),
      );
      assert.ok(shortTokenResults.ids.includes(productId));
      const shortTokenSuggestions = await readTransaction(db, (tx) =>
        searchSuggestions(tx, 'ژق', 5),
      );
      assert.ok(shortTokenSuggestions.products.some((item) => item.id === productId));
      const exactWholeTitle = await readTransaction(db, (tx) =>
        searchProductIds(tx, normalized.primary, 1, 20),
      );
      assert.equal(exactWholeTitle.ids[0], productId);

      // Within the same token-prefix relevance class, in-stock comes first,
      // even if the out-of-stock title is otherwise a close textual match.
      const inStockTitle = 'نمونه ژق' + suffix;
      const inStockNormalized = normalizePersian(inStockTitle);
      await sql`
        insert into product(
          id,title,brand_id,status,sale_eligibility_status,active,
          created_by_service_code,updated_by_service_code
        ) values(
          ${inStockProductId},${inStockTitle},${brandId},'published','approved',true,
          'integration','integration'
        )
      `.execute(fixtureDb);
      await sql`
        insert into sku(
          id,product_id,option_signature,code,status,
          created_by_service_code,updated_by_service_code
        ) values(
          ${inStockSkuId},${inStockProductId},'',${'SEARCH-STOCK-' + suffix},'enabled',
          'integration','integration'
        )
      `.execute(fixtureDb);
      await sql`
        insert into inventory_account(id,sku_id,stock_location_id,on_hand,reserved)
        values(${inStockAccountId},${inStockSkuId},${stockLocationId},5,0)
      `.execute(fixtureDb);
      await sql`
        insert into route_claim(
          id,namespace_id,normalized_path,original_path,kind,product_id,status,
          created_by_service_code,updated_by_service_code
        ) values(
          ${inStockRouteId},${namespaceId},${'/search-stock-' + suffix + '/'},
          ${'/search-stock-' + suffix + '/'},'product',${inStockProductId},'active',
          'integration','integration'
        )
      `.execute(fixtureDb);
      await sql`
        insert into search_document(
          generation_id,resource_kind,resource_id,source_revision_vector,
          title_normalized,terms_normalized,terms_alternate,document_vector,route_id,visible
        ) values(
          ${generationId},'product',${inStockProductId},'{}'::jsonb,
          ${inStockNormalized.primary},${inStockNormalized.primary},
          ${inStockNormalized.alternate},
          to_tsvector('simple',${inStockNormalized.alternate}),${inStockRouteId},true
        )
      `.execute(fixtureDb);
      const rankedPrefix = await readTransaction(db, (tx) => searchProductIds(tx, 'ژق', 1, 100));
      assert.ok(rankedPrefix.ids.includes(inStockProductId));
      assert.ok(rankedPrefix.ids.includes(productId));
      assert.ok(
        rankedPrefix.ids.indexOf(inStockProductId) < rankedPrefix.ids.indexOf(productId),
        'available result should precede unavailable result within equal relevance classes',
      );

      const promotedSearch = await readTransaction(db, (tx) =>
        searchProductIds(
          tx,
          uniqueTerm + ' محصول',
          1,
          20,
          'priceAsc',
          brandId,
          undefined,
          undefined,
          '160000',
        ),
      );
      assert.deepEqual(promotedSearch.ids, [productId]);
      assert.equal(promotedSearch.filters.minPriceIrr, '150000');
      assert.equal(promotedSearch.filters.maxPriceIrr, '150000');

      const unrelated = await readTransaction(db, (tx) =>
        searchProductIds(tx, 'کاملا نامرتبط ' + randomUUID().slice(0, 8), 1, 20),
      );
      assert.equal(unrelated.ids.includes(productId), false);
    } finally {
      await sql`delete from search_document where resource_id=${inStockProductId}`.execute(
        fixtureDb,
      );
      await sql`delete from inventory_account where id=${inStockAccountId}`.execute(fixtureDb);
      await sql`delete from route_claim where id=${inStockRouteId}`.execute(fixtureDb);
      await sql`delete from sku where id=${inStockSkuId}`.execute(fixtureDb);
      await sql`delete from product where id=${inStockProductId}`.execute(fixtureDb);
      await sql`delete from search_document where resource_id=${productId}`.execute(fixtureDb);
      await sql`delete from promotion_campaign where id=${promotionId}`.execute(fixtureDb);
      await sql`delete from price_period where id=${periodId}`.execute(fixtureDb);
      await sql`update price_timeline set selected_revision_id=null where id=${timelineId}`.execute(
        fixtureDb,
      );
      await sql`delete from price_revision where id=${revisionId}`.execute(fixtureDb);
      await sql`delete from price_timeline where id=${timelineId}`.execute(fixtureDb);
      await sql`delete from sku where id=${skuId}`.execute(fixtureDb);
      await sql`
        delete from route_claim where id in (${productRouteId},${categoryRouteId},${brandRouteId})
      `.execute(fixtureDb);
      await sql`delete from product where id=${productId}`.execute(fixtureDb);
      await sql`delete from category where id=${categoryId}`.execute(fixtureDb);
      await sql`delete from brand where id=${brandId}`.execute(fixtureDb);
      await fixtureDatabase.close();
      await database.close();
    }
  },
);
