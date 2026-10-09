// Local-only, idempotent shipping bootstrap. No network write to Tapin occurs.
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { TapinClient } from '../dist/modules/shipping/tapin.js';

const required = ['DARO_DB_URL', 'DARO_TAPIN_AUTHORIZATION', 'DARO_TAPIN_SHOP_ID'];
for (const name of required) if (!process.env[name]) throw new Error('Missing ' + name);
const dbUrl = new URL(process.env.DARO_DB_URL);
if (
  !['localhost', '127.0.0.1'].includes(dbUrl.hostname) ||
  process.env.DARO_BOOTSTRAP_TAPIN_LOCAL !== 'true'
) {
  throw new Error('Local-only operation; use explicit DARO_BOOTSTRAP_TAPIN_LOCAL=true');
}
const boxId = Number(process.env.DARO_TAPIN_POST_BOX_ID ?? '4');
if (!Number.isSafeInteger(boxId) || boxId < 1) throw new Error('Invalid box selection');
const tapin = new TapinClient({
  baseUrl:
    (process.env.DARO_TAPIN_BASE_URL ?? 'https://api.tapin.ir').replace(/\/$/, '') +
    '/api/v2/public/',
  publicBaseUrl:
    (process.env.DARO_TAPIN_PUBLIC_BASE_URL ?? 'https://public.api.tapin.ir').replace(/\/$/, '') +
    '/api/v1/public/',
  authorization: process.env.DARO_TAPIN_AUTHORIZATION,
  shopId: process.env.DARO_TAPIN_SHOP_ID,
  timeoutMs: 10000,
});
const boxes = await tapin.packingBoxes();
if (!boxes.some((box) => box.id === boxId)) throw new Error('Selected box not in Tapin catalogue');
const db = new pg.Client({ connectionString: process.env.DARO_DB_URL });
try {
  await db.connect();
  await db.query('BEGIN');
  await db.query('select pg_advisory_xact_lock(742918236)');
  const provinceQuery = await db.query(
    'select p.name_fa from geo_province p join tapin_geo_province_map pm on pm.province_id=p.id where p.is_active order by p.id',
  );
  if (provinceQuery.rows.length === 0) throw new Error('Geographical mapping not synchronized');
  const zoneName = 'سراسر ایران - تاپین';
  let zone = (await db.query('select id from shipping_zone where name=$1 for update', [zoneName]))
    .rows[0];
  if (!zone) {
    zone = { id: randomUUID() };
    await db.query('insert into shipping_zone(id,name,status) values($1,$2,$3)', [
      zone.id,
      zoneName,
      'active',
    ]);
  }
  const methodCode = 'tapin_post_express';
  let method = (
    await db.query('select id from shipping_method where code=$1 for update', [methodCode])
  ).rows[0];
  if (!method) {
    method = { id: randomUUID() };
    await db.query(
      "insert into shipping_method(id,code,name,description,pricing_mode,status,tracking_enabled,eta_min_days,eta_max_days) values($1,$2,$3,$4,'provider','active',true,1,7)",
      [method.id, methodCode, 'پست پیشتاز', 'استعلام هزینه ارسال از سرویس تاپین'],
    );
  } else {
    const state = (
      await db.query('select status,pricing_mode from shipping_method where id=$1', [method.id])
    ).rows[0];
    if (state.pricing_mode !== 'provider')
      throw new Error('Existing method is not provider-priced');
  }
  await db.query(
    'insert into shipping_method_tapin_config(method_id,order_type,box_id,package_weight_g,register_type,content_type,pay_type,employee_code,kiosk_id) values($1,1,$2,0,1,1,1,-1,null) on conflict(method_id) do nothing',
    [method.id, boxId],
  );
  for (const { name_fa } of provinceQuery.rows)
    await db.query(
      'insert into shipping_zone_location(id,zone_id,province,city) values($1,$2,$3,null) on conflict do nothing',
      [randomUUID(), zone.id, name_fa],
    );
  await db.query(
    "insert into shipping_rate(id,zone_id,method_id,amount_irr,free_over_irr,status) values($1,$2,$3,0,null,'active') on conflict(zone_id,method_id) do nothing",
    [randomUUID(), zone.id, method.id],
  );
  await db.query('COMMIT');
  console.log(
    JSON.stringify({
      createdOrRetained: true,
      methodCode,
      zoneCount: provinceQuery.rows.length,
      boxId,
    }),
  );
} catch (e) {
  await db.query('ROLLBACK').catch(() => {});
  throw e;
} finally {
  await db.end();
}
