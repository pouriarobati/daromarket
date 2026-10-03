import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE INDEX product_active_created_idx
  ON product(created_at DESC,id DESC)
  WHERE active;

CREATE INDEX product_active_brand_created_idx
  ON product(brand_id,created_at DESC,id DESC)
  WHERE active AND brand_id IS NOT NULL;
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP INDEX IF EXISTS product_active_brand_created_idx;
DROP INDEX IF EXISTS product_active_created_idx;
`,
    )
    .execute(db);
}
