import { sql } from 'kysely';

export async function up(db) {
  await sql`alter table media_upload_intent
    add column processing_purpose text not null default 'product'
    check (processing_purpose in ('product','banner'))`.execute(db);
}

export async function down(db) {
  const result = await sql`select count(*)::int as count from media_upload_intent
    where processing_purpose='banner'`.execute(db);
  if (result.rows[0]?.count) throw new Error('Banner processing intents must be retained');
  await sql`alter table media_upload_intent drop column processing_purpose`.execute(db);
}
