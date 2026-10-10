export const LEGACY_WOO_DDL = String.raw`CREATE SCHEMA IF NOT EXISTS legacy_woo;
REVOKE ALL ON SCHEMA legacy_woo FROM PUBLIC;

CREATE TABLE IF NOT EXISTS legacy_woo.snapshot (
 snapshot_key char(64) PRIMARY KEY CHECK(snapshot_key ~ '^[0-9a-f]{64}$'),
 source_origin text NOT NULL CHECK(source_origin='https://daromarket.com'),
 captured_at timestamptz NOT NULL,
 completed_at timestamptz NOT NULL,
 expected_counts jsonb NOT NULL CHECK(jsonb_typeof(expected_counts)='object'),
 load_state text NOT NULL DEFAULT 'loading' CHECK(load_state IN ('loading','complete')),
 recorded_at timestamptz NOT NULL DEFAULT now(), loaded_at timestamptz
);
CREATE TABLE IF NOT EXISTS legacy_woo.customer_revision(
 snapshot_key char(64) NOT NULL REFERENCES legacy_woo.snapshot(snapshot_key),
 source_customer_id bigint NOT NULL CHECK(source_customer_id>0),
 source_row_sha256 char(64) NOT NULL CHECK(source_row_sha256 ~ '^[0-9a-f]{64}$'),
 email text, first_name text, last_name text,
 billing jsonb NOT NULL CHECK(jsonb_typeof(billing)='object'),
 shipping jsonb NOT NULL CHECK(jsonb_typeof(shipping)='object'),
 source_created_at text, source_modified_at text,
 verified_mobile_claim boolean NOT NULL DEFAULT false CHECK(verified_mobile_claim=false),
 auth_link_allowed boolean NOT NULL DEFAULT false CHECK(auth_link_allowed=false),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(snapshot_key,source_customer_id)
);
CREATE INDEX IF NOT EXISTS legacy_woo_customer_source ON legacy_woo.customer_revision(source_customer_id,snapshot_key);
CREATE TABLE IF NOT EXISTS legacy_woo.order_revision(
 snapshot_key char(64) NOT NULL REFERENCES legacy_woo.snapshot(snapshot_key),
 source_order_id bigint NOT NULL CHECK(source_order_id>0),
 source_row_sha256 char(64) NOT NULL CHECK(source_row_sha256 ~ '^[0-9a-f]{64}$'),
 source_customer_id bigint,
 is_guest boolean NOT NULL,
 source_order_number text NOT NULL,
 source_status text NOT NULL CHECK(length(source_status)>0),
 source_currency text NOT NULL CHECK(source_currency='IRT'),
 subtotal_irr numeric(38,0) NOT NULL CHECK(subtotal_irr>=0),
 discount_irr numeric(38,0) NOT NULL CHECK(discount_irr>=0),
 shipping_irr numeric(38,0) NOT NULL CHECK(shipping_irr>=0),
 tax_irr numeric(38,0) NOT NULL CHECK(tax_irr>=0),
 total_irr numeric(38,0) NOT NULL CHECK(total_irr>=0),
 source_created_at text, source_modified_at text,
 source_paid_at text, source_completed_at text,
 payment_method text, payment_reference text,
 billing jsonb NOT NULL CHECK(jsonb_typeof(billing)='object'),
 shipping jsonb NOT NULL CHECK(jsonb_typeof(shipping)='object'),
 shipping_lines jsonb NOT NULL CHECK(jsonb_typeof(shipping_lines)='array'),
 refunds jsonb NOT NULL CHECK(jsonb_typeof(refunds)='array'),
 source_customer_note text,
 payment_reconciled boolean NOT NULL DEFAULT false CHECK(payment_reconciled=false),
 fulfillment_reconciled boolean NOT NULL DEFAULT false CHECK(fulfillment_reconciled=false),
 operational_apply_allowed boolean NOT NULL DEFAULT false CHECK(operational_apply_allowed=false),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(snapshot_key,source_order_id),
 CHECK((source_customer_id IS NULL)=is_guest)
);
CREATE INDEX IF NOT EXISTS legacy_woo_order_source ON legacy_woo.order_revision(source_order_id,snapshot_key);
CREATE INDEX IF NOT EXISTS legacy_woo_order_status ON legacy_woo.order_revision(snapshot_key,source_status);
CREATE INDEX IF NOT EXISTS legacy_woo_order_customer ON legacy_woo.order_revision(snapshot_key,source_customer_id);
CREATE TABLE IF NOT EXISTS legacy_woo.order_line_revision(
 snapshot_key char(64) NOT NULL,
 source_order_id bigint NOT NULL,
 position integer NOT NULL CHECK(position>=0),
 source_line_id bigint NOT NULL CHECK(source_line_id>0),
 source_product_id bigint,source_variation_id bigint,
 title text NOT NULL CHECK(length(btrim(title))>0),
 source_sku text,
 quantity integer NOT NULL CHECK(quantity>0),
 source_unit_price_irr numeric(38,0) NOT NULL CHECK(source_unit_price_irr>=0),
 subtotal_irr numeric(38,0) NOT NULL CHECK(subtotal_irr>=0),
 total_irr numeric(38,0) NOT NULL CHECK(total_irr>=0),
 subtotal_tax_irr numeric(38,0) NOT NULL CHECK(subtotal_tax_irr>=0),
 total_tax_irr numeric(38,0) NOT NULL CHECK(total_tax_irr>=0),
 PRIMARY KEY(snapshot_key,source_order_id,position),
 FOREIGN KEY(snapshot_key,source_order_id)
  REFERENCES legacy_woo.order_revision(snapshot_key,source_order_id)
);
CREATE INDEX IF NOT EXISTS legacy_woo_line_product_source ON legacy_woo.order_line_revision(source_product_id,snapshot_key);
CREATE INDEX IF NOT EXISTS legacy_woo_line_variation_source ON legacy_woo.order_line_revision(source_variation_id,snapshot_key);`;

export async function up(db) {
  const { sql } = await import('kysely');
  await sql.raw(LEGACY_WOO_DDL).execute(db);
}

// Data-bearing archive is forward-only. No destructive DOWN on live source evidence.
export async function down() {
  throw new Error('Legacy WooCommerce archive is forward-only; use a reviewed retention migration');
}
