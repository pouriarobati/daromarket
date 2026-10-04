import { sql } from 'kysely';

export async function up(db) {
  await sql`
    create index category_active_name_trgm
      on category using gin (name gin_trgm_ops)
      where status='active'
  `.execute(db);
  await sql`
    create index brand_active_name_trgm
      on brand using gin (name gin_trgm_ops)
      where status='active'
  `.execute(db);
}

export async function down(db) {
  await sql`drop index if exists brand_active_name_trgm`.execute(db);
  await sql`drop index if exists category_active_name_trgm`.execute(db);
}
