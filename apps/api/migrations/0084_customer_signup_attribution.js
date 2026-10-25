import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE customer_signup_attribution (
  customer_id uuid PRIMARY KEY REFERENCES customer_profile(principal_id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_signup_attribution_session_time
  ON customer_signup_attribution(session_id,created_at DESC);
`,
    )
    .execute(db);

  const current = await sql`select current_user as name`.execute(db);
  const owner = current.rows[0]?.name;
  const runtime =
    owner === 'daromarket_migrator'
      ? 'daromarket_runtime'
      : owner === 'daromarket_test_migrator'
        ? 'daromarket_test_runtime'
        : null;
  if (!runtime) throw new Error('Approved migration role required');
  await sql
    .raw(`GRANT SELECT,INSERT,DELETE ON customer_signup_attribution TO ${runtime}`)
    .execute(db);
}

export async function down(db) {
  await sql.raw('DROP TABLE IF EXISTS customer_signup_attribution;').execute(db);
}
