import { sql } from 'kysely';
export async function up(db) {
  await sql`alter table home_section add column display_style text not null default 'default' check (display_style in ('default','circle_rail','goal_grid'))`.execute(
    db,
  );
}
export async function down(db) {
  await sql`alter table home_section drop column display_style`.execute(db);
}
