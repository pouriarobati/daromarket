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
import { readOutboxBacklog } from '../../foundation/outbox.js';

await test('worker backlog snapshot exposes pending, dead-letter and oldest outstanding age', async (t) => {
  const config = loadBackendConfig();
  assertTestDatabase(config.database, config.environment);
  const logger = createLogger(config, 'tooling', () => {});
  const database = createDatabase(config.database, logger);
  const fixtureConfig = readDatabaseConfig(process.env, true);
  assertTestDatabase(fixtureConfig, config.environment, true);
  const fixtureDatabase = createDatabase(fixtureConfig, logger);
  const pendingEvent = randomUUID();
  const deadEvent = randomUUID();
  const pendingDelivery = randomUUID();
  const deadDelivery = randomUUID();

  t.after(async () => {
    await sql`delete from outbox_delivery where id in (${pendingDelivery},${deadDelivery})`.execute(
      fixtureDatabase.db,
    );
    await sql`delete from outbox_event where id in (${pendingEvent},${deadEvent})`.execute(
      fixtureDatabase.db,
    );
    await fixtureDatabase.close();
    await database.close();
  });

  const before = await readOutboxBacklog(database.db);
  const operationId = randomUUID();
  const requestId = randomUUID();
  const aggregateA = randomUUID();
  const aggregateB = randomUUID();

  await sql`
    insert into outbox_event(
      id,recorded_at,event_type,aggregate_type,aggregate_id,aggregate_version,
      schema_version,payload,operation_id,request_id,correlation_id,registry_version
    ) values
      (${pendingEvent},now()-interval '15 seconds','monitoring.fixture.v1','Monitoring',
        ${aggregateA},1,1,'{}'::jsonb,${operationId},${requestId},${requestId},'test-v1'),
      (${deadEvent},now()-interval '5 seconds','monitoring.fixture.v1','Monitoring',
        ${aggregateB},1,1,'{}'::jsonb,${randomUUID()},${randomUUID()},${randomUUID()},'test-v1')
  `.execute(fixtureDatabase.db);
  await sql`
    insert into outbox_delivery(id,event_id,consumer_code,state,last_error_code)
    values
      (${pendingDelivery},${pendingEvent},'monitor.pending','pending',null),
      (${deadDelivery},${deadEvent},'monitor.dead','dead_letter','fixture')
  `.execute(fixtureDatabase.db);

  const snapshot = await readOutboxBacklog(database.db);
  assert.equal(snapshot.pending, before.pending + 1);
  assert.equal(snapshot.deadLetter, before.deadLetter + 1);
  assert.ok(snapshot.oldestOutstandingSeconds >= Math.max(10, before.oldestOutstandingSeconds));
});
