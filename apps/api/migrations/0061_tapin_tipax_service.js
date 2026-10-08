import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE shipping_method
  ADD COLUMN provider_code text,
  ADD COLUMN provider_service_code text;

UPDATE shipping_method
SET provider_code='tapin',provider_service_code='post'
WHERE pricing_mode='provider';

ALTER TABLE shipping_method
  ADD CONSTRAINT shipping_method_provider_pair CHECK (
    (pricing_mode='static' AND provider_code IS NULL AND provider_service_code IS NULL)
    OR
    (pricing_mode='provider' AND provider_code IS NOT NULL AND provider_service_code IS NOT NULL)
  ),
  ADD CONSTRAINT shipping_method_provider_service_fk
  FOREIGN KEY(provider_code,provider_service_code)
  REFERENCES shipping_provider_service(provider_code,service_code);

CREATE TABLE shipping_method_tipax_config (
  method_id uuid PRIMARY KEY REFERENCES shipping_method ON DELETE CASCADE,
  product_type_id integer NOT NULL CHECK(product_type_id IN (1,2,3,4)),
  payment_type integer NOT NULL CHECK(payment_type IN (10,20)),
  service_type integer NOT NULL CHECK(service_type IN (2,7)),
  delivery_type integer NOT NULL CHECK(delivery_type IN (10,20)),
  pickup_type integer NOT NULL CHECK(pickup_type IN (10,20)),
  register_type integer NOT NULL DEFAULT 2 CHECK(register_type IN (0,2)),
  package_weight_g integer NOT NULL DEFAULT 0 CHECK(package_weight_g>=0 AND package_weight_g<=5000),
  enable_label_privacy boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE checkout_attempt
  ADD COLUMN latitude double precision,
  ADD COLUMN longitude double precision,
  ADD CONSTRAINT checkout_attempt_coordinates_pair CHECK(
    (latitude IS NULL AND longitude IS NULL)
    OR
    (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
  );

ALTER TABLE customer_address
  ADD COLUMN latitude double precision,
  ADD COLUMN longitude double precision,
  ADD CONSTRAINT customer_address_coordinates_pair CHECK(
    (latitude IS NULL AND longitude IS NULL)
    OR
    (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
  );

ALTER TABLE checkout_quote
  ADD COLUMN shipping_provider_service_code text,
  ADD COLUMN shipping_provider_metadata jsonb,
  ADD CONSTRAINT checkout_quote_provider_metadata_object CHECK(
    shipping_provider_metadata IS NULL OR jsonb_typeof(shipping_provider_metadata)='object'
  );

ALTER TABLE commerce_order
  ADD COLUMN delivery_latitude double precision,
  ADD COLUMN delivery_longitude double precision,
  ADD COLUMN shipping_provider_service_code text,
  ADD CONSTRAINT commerce_order_coordinates_pair CHECK(
    (delivery_latitude IS NULL AND delivery_longitude IS NULL)
    OR
    (delivery_latitude BETWEEN -90 AND 90 AND delivery_longitude BETWEEN -180 AND 180)
  );

ALTER TABLE shipment
  ADD COLUMN provider_service_code text,
  ADD COLUMN provider_metadata jsonb,
  ADD CONSTRAINT shipment_provider_metadata_object CHECK(
    provider_metadata IS NULL OR jsonb_typeof(provider_metadata)='object'
  );

CREATE INDEX shipping_method_provider_service
  ON shipping_method(provider_code,provider_service_code)
  WHERE pricing_mode='provider';
CREATE INDEX shipment_provider_service_sync
  ON shipment(provider_code,provider_service_code,status,updated_at,id)
  WHERE provider_code IS NOT NULL AND provider_order_id IS NOT NULL
    AND status NOT IN ('delivered','cancelled');
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP INDEX IF EXISTS shipment_provider_service_sync;
DROP INDEX IF EXISTS shipping_method_provider_service;

ALTER TABLE shipment
  DROP CONSTRAINT IF EXISTS shipment_provider_metadata_object,
  DROP COLUMN IF EXISTS provider_metadata,
  DROP COLUMN IF EXISTS provider_service_code;

ALTER TABLE commerce_order
  DROP CONSTRAINT IF EXISTS commerce_order_coordinates_pair,
  DROP COLUMN IF EXISTS shipping_provider_service_code,
  DROP COLUMN IF EXISTS delivery_longitude,
  DROP COLUMN IF EXISTS delivery_latitude;

ALTER TABLE checkout_quote
  DROP CONSTRAINT IF EXISTS checkout_quote_provider_metadata_object,
  DROP COLUMN IF EXISTS shipping_provider_metadata,
  DROP COLUMN IF EXISTS shipping_provider_service_code;

ALTER TABLE customer_address
  DROP CONSTRAINT IF EXISTS customer_address_coordinates_pair,
  DROP COLUMN IF EXISTS longitude,
  DROP COLUMN IF EXISTS latitude;

ALTER TABLE checkout_attempt
  DROP CONSTRAINT IF EXISTS checkout_attempt_coordinates_pair,
  DROP COLUMN IF EXISTS longitude,
  DROP COLUMN IF EXISTS latitude;

DROP TABLE IF EXISTS shipping_method_tipax_config;

ALTER TABLE shipping_method
  DROP CONSTRAINT IF EXISTS shipping_method_provider_service_fk,
  DROP CONSTRAINT IF EXISTS shipping_method_provider_pair,
  DROP COLUMN IF EXISTS provider_service_code,
  DROP COLUMN IF EXISTS provider_code;
`,
    )
    .execute(db);
}
