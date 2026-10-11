import { sql } from 'kysely';

// Existing dimensions were hardcoded; do not backfill guessed parcel dimensions.
export async function up(db) {
  await sql
    .raw(
      `
    ALTER TABLE shipping_method_tipax_config
      ADD COLUMN length_cm integer CHECK(length_cm BETWEEN 5 AND 200),
      ADD COLUMN width_cm integer CHECK(width_cm BETWEEN 5 AND 200),
      ADD COLUMN height_cm integer CHECK(height_cm BETWEEN 5 AND 200);
  `,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
    ALTER TABLE shipping_method_tipax_config
      DROP COLUMN IF EXISTS height_cm,
      DROP COLUMN IF EXISTS width_cm,
      DROP COLUMN IF EXISTS length_cm;
  `,
    )
    .execute(db);
}
