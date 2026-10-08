import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE shipping_method
  ADD COLUMN pricing_mode text NOT NULL DEFAULT 'static'
    CHECK(pricing_mode IN ('static','provider'));

CREATE TABLE shipping_method_tapin_config (
  method_id uuid PRIMARY KEY REFERENCES shipping_method ON DELETE CASCADE,
  order_type integer NOT NULL CHECK(order_type IN (0,1,3)),
  box_id integer NOT NULL CHECK(box_id>0),
  package_weight_g integer NOT NULL CHECK(package_weight_g>=0),
  register_type integer NOT NULL DEFAULT 1 CHECK(register_type IN (0,1,2)),
  content_type integer NOT NULL DEFAULT 1 CHECK(content_type IN (1,2,3,4)),
  pay_type integer NOT NULL DEFAULT 1 CHECK(pay_type IN (0,1,2,3)),
  employee_code integer NOT NULL DEFAULT -1,
  kiosk_id integer CHECK(kiosk_id IS NULL OR kiosk_id>0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE checkout_quote
  ADD COLUMN shipping_provider_code text,
  ADD COLUMN shipping_provider_cost_irr numeric(38,0)
    CHECK(shipping_provider_cost_irr IS NULL OR shipping_provider_cost_irr>=0),
  ADD COLUMN shipping_provider_province_code integer,
  ADD COLUMN shipping_provider_city_code integer,
  ADD COLUMN shipping_provider_order_type integer,
  ADD COLUMN shipping_provider_box_id integer,
  ADD COLUMN shipping_provider_package_weight_g integer,
  ADD COLUMN shipping_provider_register_type integer,
  ADD COLUMN shipping_provider_content_type integer,
  ADD COLUMN shipping_provider_pay_type integer,
  ADD COLUMN shipping_provider_employee_code integer,
  ADD COLUMN shipping_provider_kiosk_id integer;

ALTER TABLE checkout_quote_line
  ADD COLUMN shipping_weight_g integer CHECK(shipping_weight_g IS NULL OR shipping_weight_g>0);

ALTER TABLE commerce_order
  ADD COLUMN shipping_provider_code text,
  ADD COLUMN shipping_provider_cost_irr numeric(38,0)
    CHECK(shipping_provider_cost_irr IS NULL OR shipping_provider_cost_irr>=0);

ALTER TABLE commerce_order_line
  ADD COLUMN shipping_weight_g integer CHECK(shipping_weight_g IS NULL OR shipping_weight_g>0);

ALTER TABLE shipment
  ADD COLUMN provider_code text,
  ADD COLUMN provider_order_id text,
  ADD COLUMN provider_status_code integer,
  ADD COLUMN provider_status_changed_at timestamptz,
  ADD COLUMN provider_province_code integer,
  ADD COLUMN provider_city_code integer,
  ADD COLUMN provider_order_type integer,
  ADD COLUMN provider_box_id integer,
  ADD COLUMN provider_package_weight_g integer,
  ADD COLUMN provider_register_type integer,
  ADD COLUMN provider_content_type integer,
  ADD COLUMN provider_pay_type integer,
  ADD COLUMN provider_employee_code integer,
  ADD COLUMN provider_kiosk_id integer,
  ADD COLUMN provider_cost_irr numeric(38,0)
    CHECK(provider_cost_irr IS NULL OR provider_cost_irr>=0),
  ADD COLUMN registration_state text NOT NULL DEFAULT 'not_required'
    CHECK(registration_state IN ('not_required','pending','registering','registered','failed')),
  ADD COLUMN registration_error_code text,
  ADD COLUMN registration_attempts integer NOT NULL DEFAULT 0 CHECK(registration_attempts>=0),
  ADD COLUMN registration_next_attempt_at timestamptz,
  ADD COLUMN registration_lease_until timestamptz,
  ADD COLUMN registered_at timestamptz;

CREATE UNIQUE INDEX shipment_provider_order_unique
  ON shipment(provider_code,provider_order_id)
  WHERE provider_code IS NOT NULL AND provider_order_id IS NOT NULL;
CREATE INDEX shipment_provider_sync_due
  ON shipment(provider_code,status,updated_at,id)
  WHERE provider_code IS NOT NULL AND provider_order_id IS NOT NULL
    AND status NOT IN ('delivered','cancelled');
CREATE INDEX shipment_provider_registration_due
  ON shipment(registration_state,registration_next_attempt_at,id)
  WHERE provider_code='tapin' AND provider_order_id IS NULL;

CREATE TABLE shipment_provider_event (
  id uuid PRIMARY KEY,
  shipment_id uuid NOT NULL REFERENCES shipment ON DELETE CASCADE,
  provider_code text NOT NULL,
  provider_status_code integer,
  event_type text NOT NULL CHECK(length(event_type) BETWEEN 1 AND 64),
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX shipment_provider_event_history
  ON shipment_provider_event(shipment_id,occurred_at DESC,id DESC);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS shipment_provider_event;
DROP INDEX IF EXISTS shipment_provider_registration_due;
DROP INDEX IF EXISTS shipment_provider_sync_due;
DROP INDEX IF EXISTS shipment_provider_order_unique;

ALTER TABLE shipment
  DROP COLUMN IF EXISTS registered_at,
  DROP COLUMN IF EXISTS registration_lease_until,
  DROP COLUMN IF EXISTS registration_next_attempt_at,
  DROP COLUMN IF EXISTS registration_attempts,
  DROP COLUMN IF EXISTS registration_error_code,
  DROP COLUMN IF EXISTS registration_state,
  DROP COLUMN IF EXISTS provider_cost_irr,
  DROP COLUMN IF EXISTS provider_kiosk_id,
  DROP COLUMN IF EXISTS provider_employee_code,
  DROP COLUMN IF EXISTS provider_pay_type,
  DROP COLUMN IF EXISTS provider_content_type,
  DROP COLUMN IF EXISTS provider_register_type,
  DROP COLUMN IF EXISTS provider_package_weight_g,
  DROP COLUMN IF EXISTS provider_box_id,
  DROP COLUMN IF EXISTS provider_order_type,
  DROP COLUMN IF EXISTS provider_city_code,
  DROP COLUMN IF EXISTS provider_province_code,
  DROP COLUMN IF EXISTS provider_status_changed_at,
  DROP COLUMN IF EXISTS provider_status_code,
  DROP COLUMN IF EXISTS provider_order_id,
  DROP COLUMN IF EXISTS provider_code;

ALTER TABLE commerce_order_line
  DROP COLUMN IF EXISTS shipping_weight_g;

ALTER TABLE commerce_order
  DROP COLUMN IF EXISTS shipping_provider_cost_irr,
  DROP COLUMN IF EXISTS shipping_provider_code;

ALTER TABLE checkout_quote_line
  DROP COLUMN IF EXISTS shipping_weight_g;

ALTER TABLE checkout_quote
  DROP COLUMN IF EXISTS shipping_provider_kiosk_id,
  DROP COLUMN IF EXISTS shipping_provider_employee_code,
  DROP COLUMN IF EXISTS shipping_provider_pay_type,
  DROP COLUMN IF EXISTS shipping_provider_content_type,
  DROP COLUMN IF EXISTS shipping_provider_register_type,
  DROP COLUMN IF EXISTS shipping_provider_package_weight_g,
  DROP COLUMN IF EXISTS shipping_provider_box_id,
  DROP COLUMN IF EXISTS shipping_provider_order_type,
  DROP COLUMN IF EXISTS shipping_provider_city_code,
  DROP COLUMN IF EXISTS shipping_provider_province_code,
  DROP COLUMN IF EXISTS shipping_provider_cost_irr,
  DROP COLUMN IF EXISTS shipping_provider_code;

DROP TABLE IF EXISTS shipping_method_tapin_config;
ALTER TABLE shipping_method DROP COLUMN IF EXISTS pricing_mode;
`,
    )
    .execute(db);
}
