import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE payment
  DROP CONSTRAINT IF EXISTS payment_state_check,
  ADD CONSTRAINT payment_state_check
    CHECK(state IN ('pending','authorized','captured','failed','refund_pending','refunded'));

ALTER TABLE commerce_order
  DROP CONSTRAINT IF EXISTS commerce_order_payment_status_check,
  ADD CONSTRAINT commerce_order_payment_status_check
    CHECK(payment_status IN ('unpaid','authorized','paid','refund_pending','refunded','failed'));

ALTER TABLE inventory_reservation
  DROP CONSTRAINT IF EXISTS inventory_reservation_state_check,
  ADD CONSTRAINT inventory_reservation_state_check
    CHECK(state IN ('held','committed','released','expired','restored'));

ALTER TABLE inventory_movement
  DROP CONSTRAINT IF EXISTS inventory_movement_reason_code_check,
  ADD CONSTRAINT inventory_movement_reason_code_check
    CHECK(reason_code IN (
      'opening','manual_count','correction',
      'reservation_hold','reservation_release','reservation_commit','refund_restore'
    ));

CREATE TABLE payment_refund (
  id uuid PRIMARY KEY,
  payment_id uuid NOT NULL UNIQUE REFERENCES payment,
  amount_irr numeric(38,0) NOT NULL CHECK(amount_irr>0),
  state text NOT NULL DEFAULT 'pending'
    CHECK(state IN ('pending','succeeded','failed')),
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 1000),
  provider_refund_reference text,
  failure_code text,
  actor_principal_id uuid REFERENCES identity_principal,
  actor_service_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CHECK((actor_principal_id IS NOT NULL) <> (actor_service_code IS NOT NULL))
);
CREATE INDEX payment_refund_state_idx ON payment_refund(state,created_at DESC,id DESC);

CREATE TABLE payment_refund_event (
  id uuid PRIMARY KEY,
  refund_id uuid NOT NULL REFERENCES payment_refund ON DELETE CASCADE,
  provider_code text NOT NULL,
  external_event_id text NOT NULL,
  outcome text NOT NULL CHECK(outcome IN ('succeeded','failed')),
  payload_hash text NOT NULL CHECK(payload_hash ~ '^[a-f0-9]{64}$'),
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider_code,external_event_id)
);
CREATE INDEX payment_refund_event_refund_idx
  ON payment_refund_event(refund_id,received_at DESC,id DESC);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS payment_refund_event;
DROP TABLE IF EXISTS payment_refund;
ALTER TABLE inventory_movement
  DROP CONSTRAINT IF EXISTS inventory_movement_reason_code_check,
  ADD CONSTRAINT inventory_movement_reason_code_check
    CHECK(reason_code IN (
      'opening','manual_count','correction',
      'reservation_hold','reservation_release','reservation_commit'
    ));
ALTER TABLE inventory_reservation
  DROP CONSTRAINT IF EXISTS inventory_reservation_state_check,
  ADD CONSTRAINT inventory_reservation_state_check
    CHECK(state IN ('held','committed','released','expired'));
ALTER TABLE commerce_order
  DROP CONSTRAINT IF EXISTS commerce_order_payment_status_check,
  ADD CONSTRAINT commerce_order_payment_status_check
    CHECK(payment_status IN ('unpaid','authorized','paid','refunded','failed'));
ALTER TABLE payment
  DROP CONSTRAINT IF EXISTS payment_state_check,
  ADD CONSTRAINT payment_state_check
    CHECK(state IN ('pending','authorized','captured','failed','refunded'));
`,
    )
    .execute(db);
}
