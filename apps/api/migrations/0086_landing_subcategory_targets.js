import { sql } from 'kysely';

// Landing links may target either a root category or an existing subcategory.
// The application validates the corresponding parent_id shape before writing.
export async function up(db) {
  await sql
    .raw(
      `
    ALTER TABLE merchandising_landing_item
      DROP CONSTRAINT merchandising_landing_item_target_type_check,
      ADD CONSTRAINT merchandising_landing_item_target_type_check
        CHECK(target_type IN ('brand','category','subcategory','product_collection','external'));
  `,
    )
    .execute(db);
}

// Never silently turn a subcategory link into a root-category destination.
export async function down(db) {
  await sql
    .raw(
      `
    DO $$ BEGIN
      IF EXISTS (
        SELECT 1 FROM merchandising_landing_item WHERE target_type='subcategory'
      ) THEN
        RAISE EXCEPTION 'Remove subcategory landing targets before rolling back migration 0086';
      END IF;
    END $$;
    ALTER TABLE merchandising_landing_item
      DROP CONSTRAINT merchandising_landing_item_target_type_check,
      ADD CONSTRAINT merchandising_landing_item_target_type_check
        CHECK(target_type IN ('brand','category','product_collection','external'));
  `,
    )
    .execute(db);
}
