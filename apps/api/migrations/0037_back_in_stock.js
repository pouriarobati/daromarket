import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE back_in_stock_subscription (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  customer_id uuid NOT NULL REFERENCES customer_profile(principal_id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  sku_id uuid NOT NULL,
  channel text NOT NULL DEFAULT 'sms' CHECK(channel IN ('sms')),
  state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','ready','cancelled')),
  contact_hint text NOT NULL CHECK(length(contact_hint) BETWEEN 4 AND 32),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ready_at timestamptz,
  cancelled_at timestamptz,
  FOREIGN KEY(sku_id,product_id) REFERENCES sku(id,product_id) ON DELETE CASCADE,
  CHECK((state='ready')=(ready_at IS NOT NULL)),
  CHECK((state='cancelled')=(cancelled_at IS NOT NULL))
);

CREATE UNIQUE INDEX back_in_stock_active_unique
  ON back_in_stock_subscription(customer_id,sku_id)
  WHERE state='active';

CREATE INDEX back_in_stock_worker_due
  ON back_in_stock_subscription(state,updated_at,id);

CREATE INDEX back_in_stock_customer_recent
  ON back_in_stock_subscription(customer_id,created_at DESC,id DESC);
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
    .raw(`GRANT SELECT,INSERT,UPDATE,DELETE ON back_in_stock_subscription TO ${runtime}`)
    .execute(db);
}

export async function down(db) {
  await sql.raw('DROP TABLE IF EXISTS back_in_stock_subscription;').execute(db);
}
