import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE inventory_movement
  DROP CONSTRAINT IF EXISTS inventory_movement_reason_code_check,
  DROP CONSTRAINT IF EXISTS inventory_movement_reserved_delta_check;
ALTER TABLE inventory_movement
  ALTER COLUMN actor_principal_id DROP NOT NULL,
  ADD COLUMN actor_service_code text,
  ADD CONSTRAINT inventory_movement_actor_check
    CHECK((actor_principal_id IS NOT NULL) <> (actor_service_code IS NOT NULL)),
  ADD CONSTRAINT inventory_movement_reason_code_check
    CHECK(reason_code IN (
      'opening','manual_count','correction',
      'reservation_hold','reservation_release','reservation_commit'
    ));

CREATE TABLE inventory_reservation (
  id uuid PRIMARY KEY,
  checkout_attempt_id uuid NOT NULL UNIQUE REFERENCES checkout_attempt,
  order_id uuid NOT NULL UNIQUE REFERENCES commerce_order,
  state text NOT NULL DEFAULT 'held'
    CHECK(state IN ('held','committed','released','expired')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(expires_at>created_at)
);
CREATE INDEX inventory_reservation_due_idx
  ON inventory_reservation(expires_at,id) WHERE state='held';

CREATE TABLE inventory_reservation_line (
  id uuid PRIMARY KEY,
  reservation_id uuid NOT NULL REFERENCES inventory_reservation ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES inventory_account,
  sku_id uuid NOT NULL REFERENCES sku,
  quantity bigint NOT NULL CHECK(quantity>0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(reservation_id,sku_id),
  UNIQUE(reservation_id,account_id)
);

ALTER TABLE commerce_order
  ADD COLUMN tax_irr numeric(38,0) NOT NULL DEFAULT 0 CHECK(tax_irr>=0),
  ADD COLUMN checkout_attempt_id uuid UNIQUE REFERENCES checkout_attempt,
  ADD COLUMN checkout_quote_id uuid UNIQUE REFERENCES checkout_quote,
  ADD COLUMN reservation_id uuid UNIQUE REFERENCES inventory_reservation,
  ADD COLUMN delivery_province text,
  ADD COLUMN delivery_city text,
  ADD COLUMN delivery_address_line1 text,
  ADD COLUMN delivery_address_line2 text,
  ADD COLUMN delivery_postal_code text;
`,
    )
    .execute(db);

  const current = await sql`select current_user as name`.execute(db);
  const owner = current.rows[0]?.name;
  const runtime =
    owner === 'daromarket_migrator'
      ? 'daromarket_runtime'
      : owner === 'daromarket_test_migrator'
        ? 'daromarket_test_runtime'
        : null;
  if (!runtime) throw new Error('Approved migration role required');

  await sql
    .raw(`REVOKE UPDATE, DELETE, TRUNCATE ON inventory_reservation_line FROM ${runtime}`)
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
ALTER TABLE commerce_order
  DROP COLUMN IF EXISTS delivery_postal_code,
  DROP COLUMN IF EXISTS delivery_address_line2,
  DROP COLUMN IF EXISTS delivery_address_line1,
  DROP COLUMN IF EXISTS delivery_city,
  DROP COLUMN IF EXISTS delivery_province,
  DROP COLUMN IF EXISTS reservation_id,
  DROP COLUMN IF EXISTS checkout_quote_id,
  DROP COLUMN IF EXISTS checkout_attempt_id,
  DROP COLUMN IF EXISTS tax_irr;
DROP TABLE IF EXISTS inventory_reservation_line;
DROP TABLE IF EXISTS inventory_reservation;
ALTER TABLE inventory_movement
  DROP CONSTRAINT IF EXISTS inventory_movement_actor_check,
  DROP CONSTRAINT IF EXISTS inventory_movement_reason_code_check,
  DROP COLUMN IF EXISTS actor_service_code;
ALTER TABLE inventory_movement
  ALTER COLUMN actor_principal_id SET NOT NULL,
  ADD CONSTRAINT inventory_movement_reason_code_check
    CHECK(reason_code IN ('opening','manual_count','correction')),
  ADD CONSTRAINT inventory_movement_reserved_delta_check CHECK(reserved_delta=0);
`,
    )
    .execute(db);
}
