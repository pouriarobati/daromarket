import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE product
  ADD COLUMN quick_view jsonb NOT NULL
  DEFAULT '{"tags":[],"facts":[],"benefits":[],"labels":[]}'::jsonb,
  ADD CONSTRAINT product_quick_view_object
    CHECK(jsonb_typeof(quick_view)='object');
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql.raw('ALTER TABLE product DROP COLUMN quick_view;').execute(db);
}
