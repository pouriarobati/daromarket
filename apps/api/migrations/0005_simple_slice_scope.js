import { sql } from 'kysely';

// Remove unused structures introduced during this unreleased slice. Never remove records.
// The one-SKU slice retains the approved unique (product_id, option_signature) boundary.
export async function up(db) {
  for (const table of [
    'sku_option',
    'product_variant_axis',
    'attribute_value',
    'attribute_definition',
  ]) {
    await sql`lock table ${sql.table(table)} in access exclusive mode`.execute(db);
    const rows = await sql`select 1 from ${sql.table(table)} limit 1`.execute(db);
    if (rows.rows.length) throw new Error('Scope migration refuses populated attribute structures');
  }
  for (const table of [
    'sku_option',
    'product_variant_axis',
    'attribute_value',
    'attribute_definition',
  ]) {
    await sql`drop table ${sql.table(table)}`.execute(db);
  }
  await sql`create index product_title_browse on product(title,id)`.execute(db);
  await sql`create index category_name_browse on category(name,id)`.execute(db);
  await sql`create index brand_name_browse on brand(name,id)`.execute(db);
}
