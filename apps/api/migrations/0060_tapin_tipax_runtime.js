import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(`
ALTER TABLE shipping_method
  ADD COLUMN provider_service_code text
    CHECK(provider_service_code IS NULL OR provider_service_code IN ('post','tipax'));

UPDATE shipping_method
SET provider_service_code='post'
WHERE pricing_mode='provider' AND provider_service_code IS NULL;

CREATE TABLE shipping_method_tapin_tipax_config (
  method_id uuid PRIMARY KEY REFERENCES shipping_method ON DELETE CASCADE,
  product_type_id integer NOT NULL CHECK(product_type_id>0),
  packing_type_id integer NOT NULL CHECK(packing_type_id>0),
  payment_type integer NOT NULL CHECK(payment_type>0),
  service_type integer NOT NULL CHECK(service_type>0),
  delivery_type integer NOT NULL CHECK(delivery_type>0),
  pickup_type integer NOT NULL CHECK(pickup_type>0),
  package_weight_g integer NOT NULL DEFAULT 0 CHECK(package_weight_g>=0),
  enable_label_privacy boolean NOT NULL DEFAULT false,
  length_cm integer NOT NULL DEFAULT 5 CHECK(length_cm BETWEEN 1 AND 200),
  width_cm integer NOT NULL DEFAULT 5 CHECK(width_cm BETWEEN 1 AND 200),
  height_cm integer NOT NULL DEFAULT 5 CHECK(height_cm BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE checkout_quote
  ADD COLUMN shipping_provider_service_code text
    CHECK(shipping_provider_service_code IS NULL OR shipping_provider_service_code IN ('post','tipax')),
  ADD COLUMN shipping_provider_product_type_id integer,
  ADD COLUMN shipping_provider_packing_type_id integer,
  ADD COLUMN shipping_provider_payment_type integer,
  ADD COLUMN shipping_provider_service_type integer,
  ADD COLUMN shipping_provider_delivery_type integer,
  ADD COLUMN shipping_provider_pickup_type integer,
  ADD COLUMN shipping_provider_enable_label_privacy boolean,
  ADD COLUMN shipping_provider_length_cm integer,
  ADD COLUMN shipping_provider_width_cm integer,
  ADD COLUMN shipping_provider_height_cm integer;

ALTER TABLE commerce_order
  ADD COLUMN shipping_provider_service_code text
    CHECK(shipping_provider_service_code IS NULL OR shipping_provider_service_code IN ('post','tipax'));

ALTER TABLE shipment
  ADD COLUMN provider_service_code text
    CHECK(provider_service_code IS NULL OR provider_service_code IN ('post','tipax')),
  ADD COLUMN provider_product_type_id integer,
  ADD COLUMN provider_packing_type_id integer,
  ADD COLUMN provider_payment_type integer,
  ADD COLUMN provider_service_type integer,
  ADD COLUMN provider_delivery_type integer,
  ADD COLUMN provider_pickup_type integer,
  ADD COLUMN provider_enable_label_privacy boolean,
  ADD COLUMN provider_length_cm integer,
  ADD COLUMN provider_width_cm integer,
  ADD COLUMN provider_height_cm integer;

UPDATE checkout_quote
SET shipping_provider_service_code='post'
WHERE shipping_provider_code='tapin' AND shipping_provider_service_code IS NULL;

UPDATE commerce_order
SET shipping_provider_service_code='post'
WHERE shipping_provider_code='tapin' AND shipping_provider_service_code IS NULL;

UPDATE shipment
SET provider_service_code='post'
WHERE provider_code='tapin' AND provider_service_code IS NULL;

CREATE INDEX shipment_provider_service_sync_due
  ON shipment(provider_code,provider_service_code,status,updated_at,id)
  WHERE provider_code IS NOT NULL AND provider_order_id IS NOT NULL
    AND status NOT IN ('delivered','cancelled');
`)
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(`
DROP INDEX IF EXISTS shipment_provider_service_sync_due;

ALTER TABLE shipment
  DROP COLUMN IF EXISTS provider_height_cm,
  DROP COLUMN IF EXISTS provider_width_cm,
  DROP COLUMN IF EXISTS provider_length_cm,
  DROP COLUMN IF EXISTS provider_enable_label_privacy,
  DROP COLUMN IF EXISTS provider_pickup_type,
  DROP COLUMN IF EXISTS provider_delivery_type,
  DROP COLUMN IF EXISTS provider_service_type,
  DROP COLUMN IF EXISTS provider_payment_type,
  DROP COLUMN IF EXISTS provider_packing_type_id,
  DROP COLUMN IF EXISTS provider_product_type_id,
  DROP COLUMN IF EXISTS provider_service_code;

ALTER TABLE commerce_order
  DROP COLUMN IF EXISTS shipping_provider_service_code;

ALTER TABLE checkout_quote
  DROP COLUMN IF EXISTS shipping_provider_height_cm,
  DROP COLUMN IF EXISTS shipping_provider_width_cm,
  DROP COLUMN IF EXISTS shipping_provider_length_cm,
  DROP COLUMN IF EXISTS shipping_provider_enable_label_privacy,
  DROP COLUMN IF EXISTS shipping_provider_pickup_type,
  DROP COLUMN IF EXISTS shipping_provider_delivery_type,
  DROP COLUMN IF EXISTS shipping_provider_service_type,
  DROP COLUMN IF EXISTS shipping_provider_payment_type,
  DROP COLUMN IF EXISTS shipping_provider_packing_type_id,
  DROP COLUMN IF EXISTS shipping_provider_product_type_id,
  DROP COLUMN IF EXISTS shipping_provider_service_code;

DROP TABLE IF EXISTS shipping_method_tapin_tipax_config;
ALTER TABLE shipping_method DROP COLUMN IF EXISTS provider_service_code;
`)
    .execute(db);
}
