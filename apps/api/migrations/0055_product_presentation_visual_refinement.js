import { sql } from 'kysely';

const refinements = [
  ['hair-loss-care', 'shield-check', 'waves'],
  ['hair-strengthening', 'biceps-flexed', 'waves'],
  ['scalp-care', 'fingerprint', 'waves'],
];

export async function up(db) {
  for (const [code, iconKey] of refinements) {
    await sql`
      update product_presentation_definition
      set icon_key=${iconKey},updated_at=now()
      where kind='tag' and code=${code}
    `.execute(db);
  }
}

export async function down(db) {
  for (const [code, , previousIconKey] of refinements) {
    await sql`
      update product_presentation_definition
      set icon_key=${previousIconKey},updated_at=now()
      where kind='tag' and code=${code}
    `.execute(db);
  }
}
