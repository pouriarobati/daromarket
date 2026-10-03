import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE INDEX commerce_order_paid_created_idx
  ON commerce_order(created_at DESC,id DESC)
  WHERE payment_status='paid' AND status<>'cancelled';

CREATE INDEX commerce_order_line_product_order_cover_idx
  ON commerce_order_line(product_id,order_id)
  INCLUDE(quantity)
  WHERE product_id IS NOT NULL;
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP INDEX IF EXISTS commerce_order_line_product_order_cover_idx;
DROP INDEX IF EXISTS commerce_order_paid_created_idx;
`,
    )
    .execute(db);
}
