import { sql } from 'kysely';

export async function up(db) {
  await sql`alter table merchandising_banner add column mobile_media_asset_id uuid references media_asset`.execute(
    db,
  );
}

export async function down(db) {
  await sql`alter table merchandising_banner drop column mobile_media_asset_id`.execute(db);
}
