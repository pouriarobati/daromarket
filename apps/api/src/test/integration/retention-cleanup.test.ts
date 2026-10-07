import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { loadBackendConfig, assertTestDatabase } from '../../config/environment.js';
import { createDatabase } from '../../foundation/database.js';
import { createLogger } from '../../foundation/logging.js';
import { retentionPreview, runRetentionSweep } from '../../foundation/retention.js';

await test(
  'retention cleanup is bounded, preserves active sessions and protects completed idempotency',
  { timeout: 20_000 },
  async (t) => {
    const config = loadBackendConfig();
    assertTestDatabase(config.database, config.environment);
    const database = createDatabase(
      config.database,
      createLogger(config, 'tooling', () => {}),
    );
    const db = database.db;
    const analyticsId = randomUUID();
    const principalId = randomUUID();
    const expiredSessionId = randomUUID();
    const activeSessionId = randomUUID();
    const idempotencyId = randomUUID();
    const rateScope = 'retention-test-' + randomUUID();
    const policy = {
      analyticsDays: 3650,
      authChallengeDays: 3650,
      sessionDays: 3650,
      rateLimitDays: 3650,
      batchSize: 10,
      sweepIntervalMinutes: 60,
    };
    const now = new Date();

    t.after(async () => {
      await sql`delete from identity_session where id in (${expiredSessionId},${activeSessionId})`.execute(
        db,
      );
      await sql`delete from identity_principal where id=${principalId}`.execute(db);
      await database.close();
    });

    await sql`
      insert into storefront_analytics_event(
        id,event_type,session_id,path,properties,occurred_at,received_at
      ) values(
        ${analyticsId},'page_view',${randomUUID()},'/retention-test','{}'::jsonb,
        now()-interval '20 years',now()-interval '20 years'
      )
    `.execute(db);
    await sql`
      insert into identity_rate_limit(scope_code,subject_hash,window_start,attempts)
      values(${rateScope},${randomBytes(32)},now()-interval '20 years',1)
    `.execute(db);
    await sql`
      insert into identity_principal(id,realm,status)
      values(${principalId},'staff','active')
    `.execute(db);
    await sql`
      insert into identity_session(
        id,principal_id,realm,token_hash,csrf_secret_hash,issued_at,
        absolute_expires_at,idle_expires_at,proof_strength,proof_verified_at,revoked_at
      ) values
      (
        ${expiredSessionId},${principalId},'staff',${randomBytes(32)},${randomBytes(32)},
        now()-interval '21 years',now()-interval '20 years',
        now()-interval '20 years', 'password_totp',now()-interval '21 years',
        now()-interval '20 years'
      ),
      (
        ${activeSessionId},${principalId},'staff',${randomBytes(32)},${randomBytes(32)},
        now()-interval '1 hour',now()+interval '1 day',
        now()+interval '20 minutes','password_totp',now()-interval '1 hour',null
      )
    `.execute(db);
    await sql`
      insert into idempotency_record(
        id,realm,owner_scope_hash,operation_code,key_hash,request_digest,state,
        response_status,response_body,expires_at
      ) values(
        ${idempotencyId},'cart',${randomBytes(32)},'retention.test',${randomBytes(32)},
        ${randomBytes(32)},'completed',200,'{"ok":true}'::jsonb,now()-interval '20 years'
      )
    `.execute(db);

    const preview = await retentionPreview(db, policy, now);
    assert.ok(preview.eligible.analytics >= 1);
    assert.ok(preview.eligible.rate_limit >= 1);
    assert.ok(preview.eligible.staff_session >= 1);
    assert.ok(preview.protectedExpiredCompletedIdempotency >= 1);

    const deleted = await runRetentionSweep(db, policy, now);
    assert.ok(deleted.analytics >= 1);
    assert.ok(deleted.rate_limit >= 1);
    assert.ok(deleted.staff_session >= 1);
    assert.ok(deleted.analytics <= policy.batchSize);
    assert.ok(deleted.staff_session <= policy.batchSize);

    const remaining = (
      await sql<{
        analytics: string;
        rate_limit: string;
        expired_session: string;
        active_session: string;
        idempotency: string;
      }>`
        select
          (select count(*)::text from storefront_analytics_event where id=${analyticsId}) analytics,
          (select count(*)::text from identity_rate_limit where scope_code=${rateScope}) rate_limit,
          (select count(*)::text from identity_session where id=${expiredSessionId}) expired_session,
          (select count(*)::text from identity_session where id=${activeSessionId}) active_session,
          (select count(*)::text from idempotency_record where id=${idempotencyId}) idempotency
      `.execute(db)
    ).rows[0]!;
    assert.deepEqual(remaining, {
      analytics: '0',
      rate_limit: '0',
      expired_session: '0',
      active_session: '1',
      idempotency: '1',
    });

    const auditRows = (
      await sql<{ count: string }>`
        select count(*)::text count from retention_cleanup_run
        where cutoff <= ${now} and batch_size=${policy.batchSize}
      `.execute(db)
    ).rows[0]!;
    assert.ok(Number(auditRows.count) >= 8);
  },
);
