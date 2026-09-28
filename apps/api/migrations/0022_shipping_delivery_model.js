import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE shipping_zone (
  id uuid PRIMARY KEY,
  name text NOT NULL UNIQUE CHECK(length(btrim(name)) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE shipping_zone_location (
  id uuid PRIMARY KEY,
  zone_id uuid NOT NULL REFERENCES shipping_zone ON DELETE CASCADE,
  province text NOT NULL CHECK(length(btrim(province)) BETWEEN 1 AND 120),
  city text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(city IS NULL OR length(btrim(city)) BETWEEN 1 AND 120)
);
CREATE UNIQUE INDEX shipping_zone_location_unique
  ON shipping_zone_location(zone_id,province,coalesce(city,''));
CREATE INDEX shipping_zone_location_lookup
  ON shipping_zone_location(province,city,zone_id);

CREATE TABLE shipping_method (
  id uuid PRIMARY KEY,
  code text NOT NULL UNIQUE CHECK(code ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  tracking_enabled boolean NOT NULL DEFAULT true,
  eta_min_days integer NOT NULL DEFAULT 1 CHECK(eta_min_days BETWEEN 0 AND 60),
  eta_max_days integer NOT NULL DEFAULT 3 CHECK(eta_max_days BETWEEN eta_min_days AND 90),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE shipping_rate (
  id uuid PRIMARY KEY,
  zone_id uuid NOT NULL REFERENCES shipping_zone ON DELETE CASCADE,
  method_id uuid NOT NULL REFERENCES shipping_method,
  amount_irr numeric(38,0) NOT NULL CHECK(amount_irr>=0),
  free_over_irr numeric(38,0) CHECK(free_over_irr IS NULL OR free_over_irr>=0),
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
  valid_from timestamptz,
  valid_to timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(valid_to IS NULL OR valid_from IS NULL OR valid_to>valid_from),
  UNIQUE(zone_id,method_id)
);
CREATE INDEX shipping_rate_active
  ON shipping_rate(zone_id,status,valid_from,valid_to);

ALTER TABLE checkout_attempt
  ADD COLUMN shipping_method_id uuid REFERENCES shipping_method;
ALTER TABLE checkout_quote
  ADD COLUMN shipping_rate_id uuid REFERENCES shipping_rate,
  ADD COLUMN shipping_method_code text,
  ADD COLUMN shipping_method_name text,
  ADD COLUMN shipping_eta_min_days integer,
  ADD COLUMN shipping_eta_max_days integer;
ALTER TABLE commerce_order
  ADD COLUMN shipping_method_code text,
  ADD COLUMN shipping_method_name text,
  ADD COLUMN shipping_eta_min_days integer,
  ADD COLUMN shipping_eta_max_days integer;

CREATE TABLE shipment (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL UNIQUE REFERENCES commerce_order ON DELETE CASCADE,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  status text NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending','ready','shipped','delivered','failed','cancelled')),
  method_code text NOT NULL,
  method_name text NOT NULL,
  tracking_code text,
  carrier_reference text,
  shipped_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(delivered_at IS NULL OR shipped_at IS NOT NULL),
  CHECK(status<>'delivered' OR delivered_at IS NOT NULL)
);
CREATE INDEX shipment_status_idx ON shipment(status,updated_at DESC,id DESC);

CREATE TABLE shipment_event (
  id uuid PRIMARY KEY,
  shipment_id uuid NOT NULL REFERENCES shipment ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 1000),
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX shipment_event_shipment_idx
  ON shipment_event(shipment_id,occurred_at DESC,id DESC);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS shipment_event;
DROP TABLE IF EXISTS shipment;
ALTER TABLE commerce_order
  DROP COLUMN IF EXISTS shipping_eta_max_days,
  DROP COLUMN IF EXISTS shipping_eta_min_days,
  DROP COLUMN IF EXISTS shipping_method_name,
  DROP COLUMN IF EXISTS shipping_method_code;
ALTER TABLE checkout_quote
  DROP COLUMN IF EXISTS shipping_eta_max_days,
  DROP COLUMN IF EXISTS shipping_eta_min_days,
  DROP COLUMN IF EXISTS shipping_method_name,
  DROP COLUMN IF EXISTS shipping_method_code,
  DROP COLUMN IF EXISTS shipping_rate_id;
ALTER TABLE checkout_attempt DROP COLUMN IF EXISTS shipping_method_id;
DROP TABLE IF EXISTS shipping_rate;
DROP TABLE IF EXISTS shipping_method;
DROP TABLE IF EXISTS shipping_zone_location;
DROP TABLE IF EXISTS shipping_zone;
`,
    )
    .execute(db);
}
