import { sql } from 'kysely';

export async function up(db) {
  await sql`
    update search_generation
    set normalization_version='fa-search-v1'
    where schema_version=1
      and normalization_version='fa-retrieval-v1'
      and id in (
        select active_generation_id from search_control where scope_code='public'
      )
  `.execute(db);
}

export async function down(db) {
  await sql`
    update search_generation
    set normalization_version='fa-retrieval-v1'
    where schema_version=1
      and normalization_version='fa-search-v1'
      and id in (
        select active_generation_id from search_control where scope_code='public'
      )
  `.execute(db);
}
