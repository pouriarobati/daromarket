import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      "ALTER TABLE payment_attempt DROP CONSTRAINT payment_attempt_state_check;\nALTER TABLE payment_attempt ADD CONSTRAINT payment_attempt_state_check CHECK(state IN ('created','requesting','redirect_pending','authorized','captured','failed'));\nCREATE INDEX IF NOT EXISTS payment_attempt_requesting_idx ON payment_attempt(created_at,id) WHERE provider_code='zibal' AND state='requesting';",
    )
    .execute(db);
}

export async function down() {
  throw new Error(
    'Zibal request state migration is forward-only: review unsettled payment attempts before changing state contracts',
  );
}
