import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE commerce_order (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  order_number text NOT NULL UNIQUE CHECK(order_number ~ '^[A-Z0-9-]{6,40}$'),
  customer_id uuid REFERENCES identity_principal,
  customer_name text CHECK(customer_name IS NULL OR length(customer_name) <= 300),
  customer_phone text CHECK(customer_phone IS NULL OR length(customer_phone) <= 64),
  customer_email text CHECK(customer_email IS NULL OR length(customer_email) <= 320),
  status text NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending','confirmed','processing','shipped','delivered','cancelled')),
  payment_status text NOT NULL DEFAULT 'unpaid'
    CHECK(payment_status IN ('unpaid','authorized','paid','refunded','failed')),
  fulfillment_status text NOT NULL DEFAULT 'unfulfilled'
    CHECK(fulfillment_status IN ('unfulfilled','processing','shipped','delivered','cancelled')),
  subtotal_irr numeric(38,0) NOT NULL CHECK(subtotal_irr>=0),
  discount_irr numeric(38,0) NOT NULL DEFAULT 0 CHECK(discount_irr>=0),
  shipping_irr numeric(38,0) NOT NULL DEFAULT 0 CHECK(shipping_irr>=0),
  total_irr numeric(38,0) NOT NULL CHECK(total_irr>=0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX commerce_order_created_idx ON commerce_order(created_at DESC,id DESC);
CREATE INDEX commerce_order_customer_idx ON commerce_order(customer_id,created_at DESC) WHERE customer_id IS NOT NULL;
CREATE INDEX commerce_order_status_idx ON commerce_order(status,created_at DESC);

CREATE TABLE commerce_order_line (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES commerce_order ON DELETE CASCADE,
  product_id uuid,
  sku_id uuid,
  title text NOT NULL CHECK(length(title) BETWEEN 1 AND 500),
  sku_code text,
  quantity integer NOT NULL CHECK(quantity>0),
  unit_price_irr numeric(38,0) NOT NULL CHECK(unit_price_irr>=0),
  line_total_irr numeric(38,0) NOT NULL CHECK(line_total_irr>=0),
  position integer NOT NULL CHECK(position>=0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(order_id,position)
);

CREATE TABLE order_status_history (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES commerce_order ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL
    CHECK(to_status IN ('pending','confirmed','processing','shipped','delivered','cancelled')),
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 1000),
  actor_principal_id uuid REFERENCES identity_principal,
  actor_service_code text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CHECK((actor_principal_id IS NOT NULL) <> (actor_service_code IS NOT NULL))
);
CREATE INDEX order_status_history_order_idx ON order_status_history(order_id,occurred_at DESC,id DESC);

CREATE TABLE order_note (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES commerce_order ON DELETE CASCADE,
  body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 4000),
  actor_principal_id uuid REFERENCES identity_principal,
  actor_service_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK((actor_principal_id IS NOT NULL) <> (actor_service_code IS NOT NULL))
);
CREATE INDEX order_note_order_idx ON order_note(order_id,created_at DESC,id DESC);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS order_note;
DROP TABLE IF EXISTS order_status_history;
DROP TABLE IF EXISTS commerce_order_line;
DROP TABLE IF EXISTS commerce_order;
`,
    )
    .execute(db);
}
