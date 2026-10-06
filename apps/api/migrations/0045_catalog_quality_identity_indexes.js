import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE INDEX product_review_legacy_identity_lookup
  ON product_review(source_kind,source_product_id,product_id)
  WHERE source_kind='legacy_woocommerce';

CREATE INDEX legacy_product_sales_identity_lookup
  ON legacy_product_sales_snapshot(source_kind,source_product_id,product_id)
  WHERE source_kind='legacy_woocommerce';
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP INDEX IF EXISTS legacy_product_sales_identity_lookup;
DROP INDEX IF EXISTS product_review_legacy_identity_lookup;
`,
    )
    .execute(db);
}
