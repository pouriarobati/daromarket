import { sql } from 'kysely';

// Store only a PSP-validated redirect returned for an already claimed attempt.
// Never reconstruct a Digipay payment URL from an opaque ticket.
export async function up(db) {
  await sql
    .raw(
      `
    ALTER TABLE payment_attempt
      ADD COLUMN provider_redirect_url text
      CHECK(provider_redirect_url IS NULL OR length(provider_redirect_url) BETWEEN 16 AND 2048);
  `,
    )
    .execute(db);
}

export async function down(db) {
  const used = await sql`
    select count(*)::text count from payment_attempt
    where provider_redirect_url is not null
  `.execute(db);
  if (used.rows[0]?.count !== '0')
    throw new Error('Digipay redirect recovery data must be reconciled before rollback');
  await sql.raw('ALTER TABLE payment_attempt DROP COLUMN provider_redirect_url').execute(db);
}
