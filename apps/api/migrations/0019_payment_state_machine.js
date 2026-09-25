import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE payment (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  order_id uuid NOT NULL UNIQUE REFERENCES commerce_order,
  amount_irr numeric(38,0) NOT NULL CHECK(amount_irr>0),
  currency text NOT NULL DEFAULT 'IRR' CHECK(currency='IRR'),
  state text NOT NULL DEFAULT 'pending'
    CHECK(state IN ('pending','authorized','captured','failed','refunded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_state_idx ON payment(state,created_at DESC,id DESC);

CREATE TABLE payment_attempt (
  id uuid PRIMARY KEY,
  payment_id uuid NOT NULL REFERENCES payment ON DELETE CASCADE,
  attempt_no integer NOT NULL CHECK(attempt_no>0),
  provider_code text NOT NULL CHECK(provider_code ~ '^[a-z][a-z0-9_.-]{1,63}$'),
  state text NOT NULL DEFAULT 'created'
    CHECK(state IN ('created','redirect_pending','authorized','captured','failed')),
  provider_reference text,
  idempotency_key text NOT NULL CHECK(length(idempotency_key) BETWEEN 8 AND 200),
  failure_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE(payment_id,attempt_no),
  UNIQUE(payment_id,idempotency_key)
);
CREATE UNIQUE INDEX payment_attempt_provider_ref
  ON payment_attempt(provider_code,provider_reference)
  WHERE provider_reference IS NOT NULL;

CREATE TABLE payment_provider_event (
  id uuid PRIMARY KEY,
  provider_code text NOT NULL,
  external_event_id text NOT NULL,
  attempt_id uuid NOT NULL REFERENCES payment_attempt,
  outcome text NOT NULL CHECK(outcome IN ('authorized','captured','failed')),
  payload_hash text NOT NULL CHECK(payload_hash ~ '^[a-f0-9]{64}$'),
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider_code,external_event_id)
);
CREATE INDEX payment_provider_event_attempt_idx
  ON payment_provider_event(attempt_id,received_at DESC,id DESC);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS payment_provider_event;
DROP TABLE IF EXISTS payment_attempt;
DROP TABLE IF EXISTS payment;
`,
    )
    .execute(db);
}
