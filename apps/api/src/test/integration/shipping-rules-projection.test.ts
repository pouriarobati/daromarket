import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { listRules } from '../../modules/shipping/application.js';

await test('Shipping rules return Tipax parcel dimensions with a stable nullable response contract', async () => {
  const config = loadBackendConfig();
  assertTestDatabase(config.database, config.environment);
  const database = createDatabase(
    config.database,
    createLogger(config, 'tooling', () => {}),
  );
  const zoneId = randomUUID();
  const methodId = randomUUID();
  const abort = new Error('rollback_shipping_rule_projection_fixture');
  try {
    await assert.rejects(
      database.db.transaction().execute(async (tx) => {
        await sql`insert into shipping_zone(id,name,status)
          values(${zoneId},${'Shipping regression ' + zoneId},'active')`.execute(tx);
        await sql`insert into shipping_zone_location(id,zone_id,province,city)
          values(${randomUUID()},${zoneId},'تهران','تهران')`.execute(tx);
        await sql`insert into shipping_method(id,code,name,status,tracking_enabled,eta_min_days,eta_max_days)
          values(${methodId},${'regression_' + methodId},'Shipping projection test','active',true,1,2)`.execute(
          tx,
        );
        await sql`insert into shipping_rate(id,zone_id,method_id,amount_irr,status)
          values(${randomUUID()},${zoneId},${methodId},'500000','active')`.execute(tx);
        await sql`insert into shipping_method_tipax_config(method_id,product_type_id,payment_type,service_type,
          delivery_type,pickup_type,length_cm,width_cm,height_cm)
          values(${methodId},1,10,2,10,10,30,20,10)`.execute(tx);
        const response = await listRules(tx, 'http://localhost:3000');
        const rule = response.items.find((item) => item.methodId === methodId);
        assert.ok(rule, 'Created shipping rule must be returned');
        assert.equal(rule.tipaxLengthCm, 30);
        assert.equal(rule.tipaxWidthCm, 20);
        assert.equal(rule.tipaxHeightCm, 10);
        assert.equal(rule.tipaxEnableLabelPrivacy, false);
        throw abort;
      }),
      (error: unknown) => error === abort,
    );
  } finally {
    await database.close();
  }
});
