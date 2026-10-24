import { sql } from 'kysely';
export async function up(db) {
  await sql`insert into product_presentation_definition(id,kind,code,name,icon_key,value_mode,status,position)
 values('00000000-0000-4000-8000-000000000179','fact','expiry-date','تاریخ انقضا','calendar-days','text','active',170)
 on conflict do nothing`.execute(db);
}
export async function down() {
  // Preserve values already selected by editors; definition can be deactivated in Admin.
}
