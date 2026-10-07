import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE product_review (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES product,
  source_kind text NOT NULL CHECK(source_kind IN ('legacy_woocommerce')),
  source_review_id bigint NOT NULL,
  source_product_id bigint NOT NULL,
  publication_status text NOT NULL
    CHECK(publication_status IN ('published','pending','rejected','spam','trash')),
  reviewer_display_name text NOT NULL CHECK(length(reviewer_display_name) BETWEEN 1 AND 200),
  rating smallint NOT NULL CHECK(rating BETWEEN 1 AND 5),
  verified_purchase boolean NOT NULL DEFAULT false,
  review_text text NOT NULL CHECK(length(review_text)<=20000),
  source_body_html text NOT NULL CHECK(length(source_body_html)<=50000),
  source_parent_review_id bigint,
  source_created_at timestamptz NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(source_kind,source_review_id)
);

CREATE INDEX product_review_public_product_time
  ON product_review(product_id,source_created_at DESC,id DESC)
  WHERE publication_status='published';

CREATE TABLE legacy_product_sales_snapshot (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES product,
  source_kind text NOT NULL CHECK(source_kind IN ('legacy_woocommerce')),
  source_product_id bigint NOT NULL,
  metric text NOT NULL CHECK(metric IN ('lifetime_units_sold')),
  units_sold bigint NOT NULL CHECK(units_sold>=0),
  source_cutoff_at timestamptz NOT NULL,
  source_evidence text NOT NULL
    CHECK(source_evidence IN ('wc_rest_total_sales','completed_order_lines')),
  imported_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(source_kind,source_product_id,metric,source_cutoff_at)
);

CREATE INDEX legacy_product_sales_product_cutoff
  ON legacy_product_sales_snapshot(product_id,source_cutoff_at DESC,id DESC);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS legacy_product_sales_snapshot;
DROP TABLE IF EXISTS product_review;
`,
    )
    .execute(db);
}
