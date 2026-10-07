import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE checkout_order_attribution (
  order_id uuid PRIMARY KEY REFERENCES commerce_order(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX checkout_order_attribution_session_time
  ON checkout_order_attribution(session_id,created_at DESC,order_id);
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
    .raw(`GRANT SELECT,INSERT,DELETE ON checkout_order_attribution TO ${runtime}`)
    .execute(db);
}

export async function down(db) {
  await sql.raw('DROP TABLE IF EXISTS checkout_order_attribution;').execute(db);
}
