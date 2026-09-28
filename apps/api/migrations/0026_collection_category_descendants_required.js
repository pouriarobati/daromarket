import { sql } from 'kysely';

export async function up(db) {
  await sql`update product_collection set include_descendant_categories=true where include_descendant_categories=false`.execute(
    db,
  );
}

export async function down() {
  // Business-rule normalization is intentionally irreversible.
}
