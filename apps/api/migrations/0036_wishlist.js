import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE wishlist (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  customer_id uuid REFERENCES customer_profile(principal_id) ON DELETE CASCADE,
  anonymous_token_hash bytea,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK((customer_id IS NOT NULL) <> (anonymous_token_hash IS NOT NULL))
);

CREATE UNIQUE INDEX wishlist_customer_unique
  ON wishlist(customer_id) WHERE customer_id IS NOT NULL;
CREATE UNIQUE INDEX wishlist_anonymous_token_unique
  ON wishlist(anonymous_token_hash) WHERE anonymous_token_hash IS NOT NULL;

CREATE TABLE wishlist_item (
  wishlist_id uuid NOT NULL REFERENCES wishlist(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(wishlist_id,product_id)
);
CREATE INDEX wishlist_item_recent
  ON wishlist_item(wishlist_id,created_at DESC,product_id DESC);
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
    .raw(`GRANT SELECT,INSERT,UPDATE,DELETE ON wishlist,wishlist_item TO ${runtime}`)
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS wishlist_item;
DROP TABLE IF EXISTS wishlist;
`,
    )
    .execute(db);
}
