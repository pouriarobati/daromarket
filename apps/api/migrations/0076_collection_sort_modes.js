import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
    alter table product_collection drop constraint if exists product_collection_sort_mode_check;
    alter table product_collection add constraint product_collection_sort_mode_check
      check (sort_mode in ('manual','newest','price_asc','price_desc','discount_desc','discount_asc','best_selling','name_asc'));
  `,
    )
    .execute(db);
}
export async function down(db) {
  await sql
    .raw(
      `
    alter table product_collection drop constraint if exists product_collection_sort_mode_check;
    alter table product_collection add constraint product_collection_sort_mode_check
      check (sort_mode in ('manual','newest','price_asc','price_desc','discount_desc','name_asc'));
  `,
    )
    .execute(db);
}
