import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `CREATE TABLE niksms_contact_sync (
    customer_id uuid PRIMARY KEY REFERENCES customer_profile(principal_id),
    state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','leased','synced','waiting_profile','waiting_consent','failed')),
    revision bigint NOT NULL DEFAULT 1,
    attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 6),
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    lease_token uuid,
    lease_until timestamptz,
    last_checked_at timestamptz,
    last_error_code text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX niksms_contact_sync_due_idx ON niksms_contact_sync (next_attempt_at, customer_id)
    WHERE state IN ('pending','leased');`,
    )
    .execute(db);
  const owner = (await sql`select current_user as name`.execute(db)).rows[0]?.name;
  const runtime =
    owner === 'daromarket_migrator'
      ? 'daromarket_runtime'
      : owner === 'daromarket_test_migrator'
        ? 'daromarket_test_runtime'
        : null;
  if (!runtime) throw new Error('Approved migration role required');
  await sql.raw(`GRANT SELECT,INSERT,UPDATE ON niksms_contact_sync TO ${runtime}`).execute(db);
}

export async function down(db) {
  await sql.raw('DROP TABLE IF EXISTS niksms_contact_sync').execute(db);
}
