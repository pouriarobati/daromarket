import { sql } from 'kysely';

export async function up(db) {
  await sql`
    update product_presentation_definition
    set status='inactive',updated_at=now()
    where kind='tag' and code='suitable-for'
  `.execute(db);

  await sql`
    update product_presentation_definition
    set icon_key='shield-x',updated_at=now()
    where kind='tag' and code in ('sulfate-free','paraben-free')
  `.execute(db);
}

export async function down(db) {
  await sql`
    update product_presentation_definition
    set status='active',updated_at=now()
    where kind='tag' and code='suitable-for'
  `.execute(db);

  await sql`
    update product_presentation_definition
    set icon_key='flask-conical',updated_at=now()
    where kind='tag' and code in ('sulfate-free','paraben-free')
  `.execute(db);
}
