import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE product_media
  ADD COLUMN presentation_preset text NOT NULL DEFAULT 'auto'
  CHECK(presentation_preset IN ('auto','tall','jar','tube','spray','box','wide'));
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
ALTER TABLE product_media DROP COLUMN IF EXISTS presentation_preset;
`,
    )
    .execute(db);
}
