import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { Database } from './transaction.js';
import { writeTransaction } from './transaction.js';

export const retentionKinds = [
  'analytics',
  'rum',
  'errors',
  'customer_otp',
  'staff_challenge',
  'staff_preauth',
  'customer_session',
  'staff_session',
  'rate_limit',
] as const;
export type RetentionKind = (typeof retentionKinds)[number];

export type RetentionPolicy = {
  analyticsDays: number;
  authChallengeDays: number;
  sessionDays: number;
  rateLimitDays: number;
  batchSize: number;
  sweepIntervalMinutes: number;
};

export type RetentionPreview = {
  configured: true;
  cutoffs: Record<RetentionKind, string>;
  eligible: Record<RetentionKind, number>;
  protectedExpiredCompletedIdempotency: number;
};

function requiredInteger(env: NodeJS.ProcessEnv, key: string, min: number, max: number): number {
  const value = env[key];
  if (!value || !/^[1-9][0-9]*$/.test(value)) throw new Error('Invalid retention policy: ' + key);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max)
    throw new Error('Invalid retention policy: ' + key);
  return parsed;
}

export function retentionPolicyFromEnvironment(env: NodeJS.ProcessEnv): RetentionPolicy | null {
  const keys = [
    'DARO_RETENTION_ANALYTICS_DAYS',
    'DARO_RETENTION_AUTH_CHALLENGE_DAYS',
    'DARO_RETENTION_SESSION_DAYS',
    'DARO_RETENTION_RATE_LIMIT_DAYS',
    'DARO_RETENTION_BATCH_SIZE',
    'DARO_RETENTION_SWEEP_INTERVAL_MINUTES',
  ] as const;
  const present = keys.filter((key) => env[key] !== undefined);
  if (!present.length) return null;
  if (present.length !== keys.length) throw new Error('Incomplete retention policy');
  return {
    analyticsDays: requiredInteger(env, keys[0], 1, 3650),
    authChallengeDays: requiredInteger(env, keys[1], 1, 3650),
    sessionDays: requiredInteger(env, keys[2], 1, 3650),
    rateLimitDays: requiredInteger(env, keys[3], 1, 3650),
    batchSize: requiredInteger(env, keys[4], 1, 1000),
    sweepIntervalMinutes: requiredInteger(env, keys[5], 5, 1440),
  };
}

function cutoff(now: Date, days: number): Date {
  return new Date(now.getTime() - days * 86_400_000);
}

export function retentionCutoffs(
  policy: RetentionPolicy,
  now = new Date(),
): Record<RetentionKind, Date> {
  const analytics = cutoff(now, policy.analyticsDays);
  const challenge = cutoff(now, policy.authChallengeDays);
  const session = cutoff(now, policy.sessionDays);
  const rateLimit = cutoff(now, policy.rateLimitDays);
  return {
    analytics,
    rum: analytics,
    errors: analytics,
    customer_otp: challenge,
    staff_challenge: challenge,
    staff_preauth: challenge,
    customer_session: session,
    staff_session: session,
    rate_limit: rateLimit,
  };
}

function safeCount(value: string | number | bigint | null | undefined): number {
  const parsed = Number(value ?? 0);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Unsafe retention count');
  return parsed;
}

export async function retentionPreview(
  db: Database,
  policy: RetentionPolicy,
  now = new Date(),
): Promise<RetentionPreview> {
  const c = retentionCutoffs(policy, now);
  const row = (
    await sql<{
      analytics: string;
      rum: string;
      errors: string;
      customer_otp: string;
      staff_challenge: string;
      staff_preauth: string;
      customer_session: string;
      staff_session: string;
      rate_limit: string;
      protected_idempotency: string;
    }>`
      select
        (select count(*)::text from storefront_analytics_event where received_at < ${c.analytics}) analytics,
        (select count(*)::text from storefront_rum_sample where received_at < ${c.rum}) rum,
        (select count(*)::text from operational_error_event where received_at < ${c.errors}) errors,
        (select count(*)::text from customer_otp_challenge where expires_at < ${c.customer_otp}) customer_otp,
        (select count(*)::text from identity_challenge where expires_at < ${c.staff_challenge}) staff_challenge,
        (select count(*)::text from identity_preauth p
          where p.expires_at < ${c.staff_preauth}
            and not exists(select 1 from identity_challenge x where x.preauth_id=p.id)) staff_preauth,
        (select count(*)::text from customer_session
          where least(absolute_expires_at,idle_expires_at,coalesce(revoked_at,'infinity'::timestamptz))
            < ${c.customer_session}) customer_session,
        (select count(*)::text from identity_session
          where least(absolute_expires_at,idle_expires_at,coalesce(revoked_at,'infinity'::timestamptz))
            < ${c.staff_session}) staff_session,
        (select count(*)::text from identity_rate_limit where window_start < ${c.rate_limit}) rate_limit,
        (select count(*)::text from idempotency_record
          where state='completed' and expires_at < ${now}) protected_idempotency
    `.execute(db)
  ).rows[0];
  if (!row) throw new Error('Retention preview unavailable');
  return {
    configured: true,
    cutoffs: Object.fromEntries(
      retentionKinds.map((kind) => [kind, c[kind].toISOString()]),
    ) as Record<RetentionKind, string>,
    eligible: Object.fromEntries(
      retentionKinds.map((kind) => [kind, safeCount(row[kind])]),
    ) as Record<RetentionKind, number>,
    protectedExpiredCompletedIdempotency: safeCount(row.protected_idempotency),
  };
}

export async function runRetentionSweep(
  db: Database,
  policy: RetentionPolicy,
  now = new Date(),
): Promise<Record<RetentionKind, number>> {
  const c = retentionCutoffs(policy, now);
  const deleted = {} as Record<RetentionKind, number>;
  for (const kind of retentionKinds) {
    deleted[kind] = await writeTransaction(db, async (tx) => {
      const count =
        kind === 'errors'
          ? (
              await sql<{ id: string }>`
            with doomed as (
              select id from operational_error_event where received_at < ${c.errors}
              order by received_at,id limit ${policy.batchSize} for update skip locked
            )
            delete from operational_error_event t using doomed d where t.id=d.id returning t.id
          `.execute(tx)
            ).rows.length
          : safeCount(
              (
                await sql<{ deleted: number }>`
            select retention_cleanup_batch(${kind},${c[kind]},${policy.batchSize})::int deleted
          `.execute(tx)
              ).rows[0]?.deleted,
            );
      await sql`
        insert into retention_cleanup_run(id,kind,cutoff,batch_size,deleted_count)
        values(${randomUUID()},${kind},${c[kind]},${policy.batchSize},${count})
      `.execute(tx);
      return count;
    });
  }
  return deleted;
}
