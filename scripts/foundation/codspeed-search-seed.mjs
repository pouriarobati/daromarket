import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { localEnvironment, root } from './process.mjs';

// This fixture is intentionally available only to disposable CI databases.
// Never use it on a developer's persistent local test or production database.
if (process.env.GITHUB_ACTIONS !== 'true' || process.env.DARO_CI_EPHEMERAL !== 'true') {
  throw new Error('CodSpeed search seed is restricted to ephemeral GitHub Actions');
}
if (process.env.DARO_ENV !== 'test' || !process.env.DARO_DB_URL) {
  Object.assign(process.env, await localEnvironment('test'));
}

const fromApi = (file) => import(pathToFileURL(resolve(root, 'apps/api/dist', file)).href);
const [
  { loadBackendConfig, readDatabaseConfig, assertTestDatabase },
  { createDatabase },
  { createLogger },
  { loadSecurityConfig },
  { provisionReferences },
] = await Promise.all([
  fromApi('config/environment.js'),
  fromApi('foundation/database.js'),
  fromApi('foundation/logging.js'),
  fromApi('config/security.js'),
  fromApi('workflows/provision.js'),
]);
const config = loadBackendConfig();
assertTestDatabase(config.database, config.environment);
const fixtureConfig = readDatabaseConfig(undefined, true);
assertTestDatabase(fixtureConfig, config.environment, true);
const logger = createLogger(config, 'tooling', () => {});
const runtime = createDatabase(config.database, logger);
const fixture = createDatabase(fixtureConfig, logger);

try {
  await provisionReferences(runtime.db, loadSecurityConfig().publicOrigin);
  const client = await fixture.pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: refs } = await client.query(`
      select
        (select id from identity_principal order by created_at limit 1) principal_id,
        (select id from money_unit order by recorded_at limit 1) money_unit_id,
        (select id from stock_location where status='active' limit 1) location_id,
        (select id from route_namespace order by created_at limit 1) namespace_id,
        (select active_generation_id from search_control where scope_code='public') generation_id
    `);
    const ref = refs[0];
    for (const key of [
      'principal_id',
      'money_unit_id',
      'location_id',
      'namespace_id',
      'generation_id',
    ]) {
      assert.ok(ref[key], `Missing benchmark reference: ${key}`);
    }

    const { rows: ids } = await client.query(
      'select gen_random_uuid() brand_id, gen_random_uuid() category_id, gen_random_uuid() tag',
    );
    const { brand_id: brandId, category_id: categoryId, tag } = ids[0];
    await client.query(
      "insert into brand(id,name,status,created_by_service_code,updated_by_service_code) values($1,$2,'active','integration','integration')",
      [brandId, `CodSpeed Search ${tag}`],
    );
    await client.query(
      "insert into category(id,parent_id,name,position,status,created_by_service_code,updated_by_service_code) values($1,null,$2,2000000000,'active','integration','integration')",
      [categoryId, `CodSpeed Search ${tag}`],
    );

    await client.query(`
      create temporary table codspeed_rows on commit drop as
      select
        i,
        gen_random_uuid() product_id,
        gen_random_uuid() sku_id,
        gen_random_uuid() timeline_id,
        gen_random_uuid() revision_id,
        gen_random_uuid() period_id,
        gen_random_uuid() route_id,
        gen_random_uuid() account_id,
        (
          case i % 5
            when 0 then 'ویتامین سی 500 میلی گرم'
            when 1 then 'آهن مکمل روزانه'
            when 2 then 'مولتی ویتامین مینرال'
            when 3 then 'ویتامین دی سه'
            else 'امگا سه روغن ماهی'
          end || ' مدل ' || lpad(i::text,4,'0')
        ) title
      from generate_series(1,2400) as t(i)
    `);
    await client.query(
      `
      insert into product(id,title,brand_id,status,sale_eligibility_status,active,created_by_service_code,updated_by_service_code)
      select product_id,title,$1,'published','approved',true,'integration','integration' from codspeed_rows
    `,
      [brandId],
    );
    await client.query(
      `
      insert into product_category(product_id,category_id,assigned_by)
      select product_id,$1,$2 from codspeed_rows
    `,
      [categoryId, ref.principal_id],
    );
    await client.query(
      `
      insert into route_claim(id,namespace_id,normalized_path,original_path,kind,product_id,status,created_by_service_code,updated_by_service_code)
      select route_id,$1,'/codspeed-'||$2::text||'-'||i||'/','/codspeed-'||$2::text||'-'||i||'/','product',product_id,'active','integration','integration'
      from codspeed_rows
    `,
      [ref.namespace_id, tag],
    );
    await client.query(
      `
      insert into sku(id,product_id,option_signature,code,status,created_by_service_code,updated_by_service_code)
      select sku_id,product_id,'','CSPD-'||$1::text||'-'||i,'enabled','integration','integration' from codspeed_rows
    `,
      [tag],
    );
    await client.query(
      `
      insert into price_timeline(id,sku_id,money_unit_id,created_by,updated_by)
      select timeline_id,sku_id,$1,$2,$2 from codspeed_rows
    `,
      [ref.money_unit_id, ref.principal_id],
    );
    await client.query(
      `
      insert into price_revision(id,timeline_id,revision_number,reason,finance_policy_version,actor_principal_id,operation_id,request_id)
      select revision_id,timeline_id,1,'codspeed fixture','consumer-price-v1',$1,gen_random_uuid(),gen_random_uuid()
      from codspeed_rows
    `,
      [ref.principal_id],
    );
    await client.query(`
      update price_timeline pt set selected_revision_id=r.revision_id
      from codspeed_rows r where pt.id=r.timeline_id
    `);
    await client.query(`
      insert into price_period(
        id,revision_id,valid_from,valid_to,selling_minor,comparison_minor,
        input_selling_text,input_selling_unit,input_comparison_text,input_comparison_unit,rounding_policy_version
      )
      select period_id,revision_id,now()-interval '1 day',null,
        100000+i*100,null,(10000+i*10)::text,'toman',null,null,'consumer-price-v1'
      from codspeed_rows
    `);
    await client.query(
      `
      insert into inventory_account(id,sku_id,stock_location_id,on_hand,reserved)
      select account_id,sku_id,$1,case when i%7=0 then 0 else 10 end,0
      from codspeed_rows
    `,
      [ref.location_id],
    );
    await client.query(
      `
      insert into search_document(
        generation_id,resource_kind,resource_id,source_revision_vector,
        title_normalized,terms_normalized,terms_alternate,document_vector,route_id,visible
      )
      select $1,'product',product_id,'{"codspeed":"fixture-v1"}'::jsonb,
        title,title,title,to_tsvector('simple',title),route_id,true
      from codspeed_rows
    `,
      [ref.generation_id],
    );
    const { rows: counts } = await client.query(
      `
      select count(*)::integer as count from search_document
      where generation_id=$1 and resource_kind='product'
        and resource_id in (select product_id from codspeed_rows)
    `,
      [ref.generation_id],
    );
    assert.equal(counts[0].count, 2400);
    await client.query('COMMIT');
    await client.query('ANALYZE search_document');
    await client.query('ANALYZE product');
    process.stdout.write(
      'CodSpeed: 2400 synthetic search products seeded in isolated CI test database.\n',
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
} finally {
  await Promise.all([runtime.close(), fixture.close()]);
}
