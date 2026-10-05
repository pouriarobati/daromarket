import { sql } from 'kysely';

export async function up(db) {
  await sql`
    create index product_review_legacy_source_product
      on product_review(source_kind,source_product_id,product_id)
      where source_kind='legacy_woocommerce' and source_product_id is not null
  `.execute(db);
}

export async function down(db) {
  await sql`drop index if exists product_review_legacy_source_product`.execute(db);
}
