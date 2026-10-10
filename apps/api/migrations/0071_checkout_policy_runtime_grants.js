import { sql } from 'kysely';

export async function up(db) {
  const owner = (await sql`select current_user as name`.execute(db)).rows[0]?.name;
  const runtime =
    owner === 'daromarket_migrator'
      ? 'daromarket_runtime'
      : owner === 'daromarket_test_migrator'
        ? 'daromarket_test_runtime'
        : null;
  if (!runtime) throw new Error('Approved migration role required');
  // Shadow/test schemas can inherit broad default privileges. Harden after table creation.
  await sql.raw(`REVOKE INSERT,DELETE ON commerce_checkout_policy FROM ${runtime}`).execute(db);
  await sql.raw(`GRANT SELECT,UPDATE ON commerce_checkout_policy TO ${runtime}`).execute(db);
}

export async function down(db) {
  // Deliberately no permission widening on rollback.
}
