import { sql } from 'kysely';

// Server-owned lifecycle for the checkout result capability.
// Legacy stateless checkout cookies are deliberately NOT backfilled because
// no trustworthy per-attempt proof issuance/expiry time was persisted.
export async function up(db) {
  await sql
    .raw(
      `
    CREATE TABLE checkout_recovery_proof (
      id uuid PRIMARY KEY,
      attempt_id uuid NOT NULL REFERENCES checkout_attempt(id) ON DELETE RESTRICT,
      token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
      issued_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL,
      revoked_at timestamptz,
      revoked_by text,
      revoke_reason text,
      CHECK (expires_at > issued_at),
      CHECK ((revoked_at IS NULL) = (revoked_by IS NULL)),
      CHECK ((revoked_at IS NULL) = (revoke_reason IS NULL)),
      CHECK (revoked_by IS NULL OR length(revoked_by) BETWEEN 1 AND 128),
      CHECK (revoke_reason IS NULL OR length(revoke_reason) BETWEEN 1 AND 128)
    );
    CREATE UNIQUE INDEX checkout_recovery_proof_current
      ON checkout_recovery_proof(attempt_id) WHERE revoked_at IS NULL;
    CREATE INDEX checkout_recovery_proof_expiration
      ON checkout_recovery_proof(expires_at) WHERE revoked_at IS NULL;
  `,
    )
    .execute(db);

  const owner = (await sql`select current_user as name`.execute(db)).rows[0]?.name;
  const runtime =
    owner === 'daromarket_migrator'
      ? 'daromarket_runtime'
      : owner === 'daromarket_test_migrator'
        ? 'daromarket_test_runtime'
        : null;
  if (!runtime) throw new Error('Approved migration role required');
  await sql.raw('GRANT SELECT,INSERT,UPDATE ON checkout_recovery_proof TO ' + runtime).execute(db);
}

export async function down(db) {
  await sql`drop table checkout_recovery_proof`.execute(db);
}
