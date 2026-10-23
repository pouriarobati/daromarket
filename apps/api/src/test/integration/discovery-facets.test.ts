import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import {
  loadBackendConfig,
  readDatabaseConfig,
  assertTestDatabase,
} from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { readTransaction } from '../../foundation/transaction.js';
import { loadSecurityConfig } from '../../config/security.js';
import { provisionReferences } from '../../workflows/provision.js';
import { categoryProductIds, brandProductIds } from '../../modules/catalog/reads.js';
import { collectionPage } from '../../workflows/storefront.js';

await test(
  'category and brand discovery facets apply price/availability before pagination with authoritative counts',
  { timeout: 30000 },
  async () => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const logger = createLogger(config, 'tooling', () => {});
    const database = createDatabase(config.database, logger);
    const fixtureConfig = readDatabaseConfig(undefined, true);
    assertTestDatabase(fixtureConfig, config.environment, true);
    const fixtureDatabase = createDatabase(fixtureConfig, logger);
    const db = database.db;
    const fixtureDb = fixtureDatabase.db;
    const security = loadSecurityConfig();
    await provisionReferences(db, security.publicOrigin);
    const suffix = randomUUID().slice(0, 8);
    const brandId = randomUUID();
    const categoryId = randomUUID();
    const categoryPosition = 1_000_000 + (Number.parseInt(suffix, 16) % 1_000_000_000);
    const productA = randomUUID();
    const productB = randomUUID();
    const skuA = randomUUID();
    const skuB = randomUUID();
    const timelineA = randomUUID();
    const timelineB = randomUUID();
    const revisionA = randomUUID();
    const revisionB = randomUUID();
    const periodA = randomUUID();
    const periodB = randomUUID();
    const accountA = randomUUID();
    const accountB = randomUUID();
    const promotionWinner = randomUUID();
    const promotionLoser = randomUUID();
    const promotionExpired = randomUUID();
    const promotionRetired = randomUUID();
    const productRouteA = randomUUID();
    const productRouteB = randomUUID();

    try {
      const principalId = (
        await sql<{
          id: string;
        }>`select id from identity_principal order by created_at limit 1`.execute(fixtureDb)
      ).rows[0]?.id;
      const moneyUnitId = (
        await sql<{ id: string }>`select id from money_unit order by recorded_at limit 1`.execute(
          fixtureDb,
        )
      ).rows[0]?.id;
      const locationId = (
        await sql<{
          id: string;
        }>`select id from stock_location where status='active' limit 1`.execute(fixtureDb)
      ).rows[0]?.id;
      const namespaceId = (
        await sql<{
          id: string;
        }>`select id from route_namespace order by created_at limit 1`.execute(fixtureDb)
      ).rows[0]?.id;
      assert.ok(principalId);
      assert.ok(moneyUnitId);
      assert.ok(locationId);
      assert.ok(namespaceId);

      await sql`
        insert into brand(id,name,status,created_by_service_code,updated_by_service_code)
        values(${brandId},${'Facet Brand ' + suffix},'active','integration','integration')
      `.execute(fixtureDb);
      await sql`
        insert into category(id,parent_id,name,position,status,created_by_service_code,updated_by_service_code)
        values(${categoryId},null,${'Facet Category ' + suffix},${categoryPosition},'active','integration','integration')
      `.execute(fixtureDb);
      for (const [productId, title] of [
        [productA, 'Facet Product A ' + suffix],
        [productB, 'Facet Product B ' + suffix],
      ] as const) {
        await sql`
          insert into product(
            id,title,brand_id,status,sale_eligibility_status,active,
            created_by_service_code,updated_by_service_code
          ) values(
            ${productId},${title},${brandId},'published','approved',true,'integration','integration'
          )
        `.execute(fixtureDb);
        await sql`insert into product_category(product_id,category_id,assigned_by) values(${productId},${categoryId},${principalId})`.execute(
          fixtureDb,
        );
      }

      for (const [routeId, productId, path] of [
        [productRouteA, productA, '/facet-product-a-' + suffix + '/'],
        [productRouteB, productB, '/facet-product-b-' + suffix + '/'],
      ] as const)
        await sql`
          insert into route_claim(
            id,namespace_id,normalized_path,original_path,kind,product_id,status,
            created_by_service_code,updated_by_service_code
          ) values(
            ${routeId},${namespaceId},${path},${path},'product',${productId},'active',
            'integration','integration'
          )
        `.execute(fixtureDb);

      for (const [skuId, productId, code] of [
        [skuA, productA, 'FACET-A-' + suffix],
        [skuB, productB, 'FACET-B-' + suffix],
      ] as const)
        await sql`
          insert into sku(
            id,product_id,option_signature,code,status,
            created_by_service_code,updated_by_service_code
          ) values(${skuId},${productId},'',${code},'enabled','integration','integration')
        `.execute(fixtureDb);

      for (const [timelineId, skuId] of [
        [timelineA, skuA],
        [timelineB, skuB],
      ] as const)
        await sql`
          insert into price_timeline(id,sku_id,money_unit_id,created_by,updated_by)
          values(${timelineId},${skuId},${moneyUnitId},${principalId},${principalId})
        `.execute(fixtureDb);

      for (const [revisionId, timelineId] of [
        [revisionA, timelineA],
        [revisionB, timelineB],
      ] as const)
        await sql`
          insert into price_revision(
            id,timeline_id,revision_number,reason,finance_policy_version,
            actor_principal_id,operation_id,request_id
          ) values(
            ${revisionId},${timelineId},1,'integration facet','consumer-price-v1',
            ${principalId},${randomUUID()},${randomUUID()}
          )
        `.execute(fixtureDb);

      await sql`update price_timeline set selected_revision_id=${revisionA} where id=${timelineA}`.execute(
        fixtureDb,
      );
      await sql`update price_timeline set selected_revision_id=${revisionB} where id=${timelineB}`.execute(
        fixtureDb,
      );
      await sql`
        insert into price_period(
          id,revision_id,valid_from,valid_to,selling_minor,comparison_minor,
          input_selling_text,input_selling_unit,input_comparison_text,input_comparison_unit,
          rounding_policy_version
        ) values(
          ${periodA},${revisionA},now()-interval '1 day',null,100000,null,
          '10000','toman',null,null,'consumer-price-v1'
        )
      `.execute(fixtureDb);
      await sql`
        insert into price_period(
          id,revision_id,valid_from,valid_to,selling_minor,comparison_minor,
          input_selling_text,input_selling_unit,input_comparison_text,input_comparison_unit,
          rounding_policy_version
        ) values(
          ${periodB},${revisionB},now()-interval '1 day',null,300000,null,
          '30000','toman',null,null,'consumer-price-v1'
        )
      `.execute(fixtureDb);

      await sql`
        insert into promotion_campaign(
          id,campaign_type,name,status,effect_type,percentage_bps,fixed_minor,
          starts_at,ends_at,retired_at,created_by,updated_by
        ) values
          (${promotionLoser},'darotime','Facet overlap loser','active','fixed_amount',null,170000,
            now()-interval '1 day',now()+interval '1 day',null,${principalId},${principalId}),
          (${promotionWinner},'darotime','Facet overlap winner','active','fixed_amount',null,180000,
            now()-interval '1 day',now()+interval '2 days',null,${principalId},${principalId}),
          (${promotionExpired},'darotime','Facet expired','active','fixed_amount',null,290000,
            now()-interval '2 days',now()-interval '1 day',null,${principalId},${principalId}),
          (${promotionRetired},'darotime','Facet retired','retired','fixed_amount',null,290000,
            now()-interval '1 day',now()+interval '1 day',now(),${principalId},${principalId})
      `.execute(fixtureDb);
      await sql`
        insert into promotion_campaign_sku(promotion_id,sku_id,assigned_by) values
          (${promotionLoser},${skuB},${principalId}),
          (${promotionWinner},${skuB},${principalId}),
          (${promotionExpired},${skuB},${principalId}),
          (${promotionRetired},${skuB},${principalId})
      `.execute(fixtureDb);

      await sql`
        insert into inventory_account(id,sku_id,stock_location_id,on_hand,reserved)
        values(${accountA},${skuA},${locationId},5,0),(${accountB},${skuB},${locationId},0,0)
      `.execute(fixtureDb);

      const category = await readTransaction(db, (tx) =>
        categoryProductIds(
          tx,
          categoryId,
          [categoryId],
          1,
          24,
          undefined,
          undefined,
          '50000',
          '150000',
          true,
        ),
      );
      assert.deepEqual(category.ids, [productA]);
      assert.equal(category.total, 1);
      assert.equal(category.filters.minPriceIrr, '100000');
      assert.equal(category.filters.maxPriceIrr, '100000');
      assert.equal(category.filters.inStockCount, 1);
      assert.equal(category.brandCounts.find((item) => item.brandId === brandId)?.count, 1);

      const brand = await readTransaction(db, (tx) =>
        brandProductIds(tx, brandId, 1, 24, 'priceDesc', undefined, undefined, false),
      );
      assert.equal(brand.total, 2);
      assert.deepEqual(brand.ids, [productB, productA]);
      assert.equal(brand.filters.minPriceIrr, '100000');
      assert.equal(brand.filters.maxPriceIrr, '120000');
      assert.equal(brand.filters.inStockCount, 1);

      const promotionFilteredBrand = await readTransaction(db, (tx) =>
        brandProductIds(tx, brandId, 1, 24, 'priceAsc', undefined, '150000', false),
      );
      assert.equal(promotionFilteredBrand.total, 2);
      assert.deepEqual(promotionFilteredBrand.ids, [productA, productB]);
      assert.equal(promotionFilteredBrand.filters.maxPriceIrr, '120000');
      // A real category with 130 brands exposed the former 101-row failure.
      // Keep fixture growth in a rolled-back transaction, including on assertion failure.
      const rollback = new Error('rollback large facet fixture');
      await assert.rejects(
        fixtureDb.transaction().execute(async (tx) => {
          const largeBrands = Array.from({ length: 102 }, () => randomUUID()).sort();
          const collectionId = randomUUID();
          const orderedProducts: string[] = [];
          await sql`insert into product_collection(id,admin_name,display_name,status,sort_mode,created_by,updated_by)
          values(${collectionId},'Pagination fixture','Pagination fixture','active','manual',${principalId},${principalId})`.execute(
            tx,
          );
          for (const id of largeBrands) {
            const productId = randomUUID();
            orderedProducts.push(productId);
            const path = '/large-facet-' + productId + '/';
            await sql`insert into brand(id,name,status,created_by_service_code,updated_by_service_code)
            values(${id},${'Large facet ' + id},'active','integration','integration')`.execute(tx);
            await sql`insert into product(id,title,brand_id,status,sale_eligibility_status,active,created_by_service_code,updated_by_service_code)
            values(${productId},'Large facet product',${id},'published','approved',true,'integration','integration')`.execute(
              tx,
            );
            await sql`insert into product_category(product_id,category_id,assigned_by) values(${productId},${categoryId},${principalId})`.execute(
              tx,
            );
            await sql`insert into product_collection_product(collection_id,product_id,position,added_by)
            values(${collectionId},${productId},${orderedProducts.length - 1},${principalId})`.execute(
              tx,
            );
            await sql`insert into route_claim(id,namespace_id,normalized_path,original_path,kind,product_id,status,created_by_service_code,updated_by_service_code)
            values(${randomUUID()},${namespaceId},${path},${path},'product',${productId},'active','integration','integration')`.execute(
              tx,
            );
          }
          const all = await categoryProductIds(tx, categoryId, [categoryId], 1, 24);
          assert.equal(all.total, 104);
          assert.equal(all.ids.length, 24);
          assert.equal(all.brandCounts.length, 101);
          const selected = largeBrands.at(-1)!;
          const filtered = await categoryProductIds(
            tx,
            categoryId,
            [categoryId],
            1,
            24,
            undefined,
            selected,
          );
          assert.equal(filtered.total, 1);
          assert.equal(filtered.brandCounts.find((item) => item.brandId === selected)?.count, 1);
          const firstPage = await collectionPage(tx, collectionId, security, 1);
          const lastPage = await collectionPage(tx, collectionId, security, 5);
          assert.deepEqual(
            firstPage.items.map((item) => item.id),
            orderedProducts.slice(0, 24),
          );
          assert.deepEqual(firstPage.pageInfo, { page: 1, hasNextPage: true });
          assert.deepEqual(
            lastPage.items.map((item) => item.id),
            orderedProducts.slice(96),
          );
          assert.deepEqual(lastPage.pageInfo, { page: 5, hasNextPage: false });
          await assert.rejects(collectionPage(tx, collectionId, security, 6), {
            code: 'ResourceNotFound',
          });
          throw rollback;
        }),
        (error) => error === rollback,
      );
    } finally {
      await sql`delete from inventory_account where id in (${accountA},${accountB})`.execute(
        fixtureDb,
      );
      await sql`delete from promotion_campaign where id in (
        ${promotionWinner},${promotionLoser},${promotionExpired},${promotionRetired}
      )`.execute(fixtureDb);
      await sql`delete from price_period where id in (${periodA},${periodB})`.execute(fixtureDb);
      await sql`update price_timeline set selected_revision_id=null where id in (${timelineA},${timelineB})`.execute(
        fixtureDb,
      );
      await sql`delete from price_revision where id in (${revisionA},${revisionB})`.execute(
        fixtureDb,
      );
      await sql`delete from price_timeline where id in (${timelineA},${timelineB})`.execute(
        fixtureDb,
      );
      await sql`delete from sku where id in (${skuA},${skuB})`.execute(fixtureDb);
      await sql`delete from route_claim where id in (${productRouteA},${productRouteB})`.execute(
        fixtureDb,
      );
      await sql`delete from product_category where product_id in (${productA},${productB})`.execute(
        fixtureDb,
      );
      await sql`delete from product where id in (${productA},${productB})`.execute(fixtureDb);
      await sql`delete from category where id=${categoryId}`.execute(fixtureDb);
      await sql`delete from brand where id=${brandId}`.execute(fixtureDb);
      await fixtureDatabase.close();
      await database.close();
    }
  },
);
