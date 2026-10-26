import { sql } from 'kysely';

export async function up(db) {
  const owner = (await sql`select current_user name`.execute(db)).rows[0]?.name;
  const runtime =
    owner === 'daromarket_migrator'
      ? 'daromarket_runtime'
      : owner === 'daromarket_test_migrator'
        ? 'daromarket_test_runtime'
        : null;
  if (!runtime) throw new Error('Approved migration role required');

  await sql
    .raw(
      `
    CREATE TABLE payment_digipay_purchase (
      attempt_id uuid PRIMARY KEY REFERENCES payment_attempt(id),
      tracking_code text COLLATE "C" NOT NULL UNIQUE
        CHECK (tracking_code ~ '^[A-Za-z0-9_-]{6,100}$'),
      ticket_type integer NOT NULL CHECK (ticket_type IN (5,13)),
      verified_amount_irr numeric(38,0) NOT NULL CHECK (verified_amount_irr>0),
      verified_at timestamptz NOT NULL DEFAULT now(),
      delivery_state text NOT NULL DEFAULT 'pending'
        CHECK (delivery_state IN ('pending','claimed','delivered','needs_reconciliation')),
      delivery_claim_id uuid,
      delivery_claimed_at timestamptz,
      delivery_invoice text,
      delivery_request_hash char(64) COLLATE "C",
      delivered_at timestamptz,
      updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK (
        (delivery_state='pending' AND delivery_claim_id IS NULL AND delivery_claimed_at IS NULL
          AND delivery_invoice IS NULL AND delivered_at IS NULL)
        OR
        (delivery_state IN ('claimed','needs_reconciliation') AND delivery_claim_id IS NOT NULL
          AND delivery_claimed_at IS NOT NULL AND delivered_at IS NULL)
        OR
        (delivery_state='delivered' AND delivery_claim_id IS NOT NULL
          AND delivery_claimed_at IS NOT NULL AND delivered_at IS NOT NULL)
      )
    );
    CREATE INDEX payment_digipay_delivery_pending
      ON payment_digipay_purchase(verified_at,attempt_id)
      WHERE delivery_state='pending';
    CREATE INDEX payment_digipay_delivery_reconcile
      ON payment_digipay_purchase(updated_at,attempt_id)
      WHERE delivery_state='needs_reconciliation';
  `,
    )
    .execute(db);
  await sql.raw('GRANT SELECT,INSERT,UPDATE ON payment_digipay_purchase TO ' + runtime).execute(db);
}

export async function down(db) {
  const existing = await sql`select count(*)::text count from payment_digipay_purchase`.execute(db);
  if (existing.rows[0]?.count !== '0')
    throw new Error('Cannot remove Digipay financial/delivery evidence');
  await sql.raw('DROP TABLE payment_digipay_purchase').execute(db);
}
