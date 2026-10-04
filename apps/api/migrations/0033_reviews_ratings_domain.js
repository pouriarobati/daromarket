import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE product_review
  DROP CONSTRAINT product_review_source_kind_check,
  ALTER COLUMN source_review_id DROP NOT NULL,
  ALTER COLUMN source_product_id DROP NOT NULL,
  ALTER COLUMN source_body_html DROP NOT NULL,
  ALTER COLUMN source_created_at DROP NOT NULL,
  ADD COLUMN version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  ADD COLUMN customer_id uuid REFERENCES customer_profile(principal_id),
  ADD COLUMN verified_purchase_evidence text,
  ADD COLUMN verified_order_line_id uuid REFERENCES commerce_order_line(id),
  ADD COLUMN moderated_at timestamptz,
  ADD COLUMN moderated_by_principal_id uuid REFERENCES identity_principal,
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();

UPDATE product_review
SET created_at=source_created_at,
    verified_purchase_evidence=CASE WHEN verified_purchase THEN 'legacy_source' ELSE NULL END;

ALTER TABLE product_review
  ADD CONSTRAINT product_review_source_kind_check
    CHECK(source_kind IN ('legacy_woocommerce','native_customer')),
  ADD CONSTRAINT product_review_source_shape_check CHECK(
    (
      source_kind='legacy_woocommerce'
      AND source_review_id IS NOT NULL
      AND source_product_id IS NOT NULL
      AND source_body_html IS NOT NULL
      AND source_created_at IS NOT NULL
      AND customer_id IS NULL
    )
    OR
    (
      source_kind='native_customer'
      AND source_review_id IS NULL
      AND source_product_id IS NULL
      AND source_body_html IS NULL
      AND source_created_at IS NULL
      AND customer_id IS NOT NULL
    )
  ),
  ADD CONSTRAINT product_review_verified_purchase_evidence_check CHECK(
    (
      NOT verified_purchase
      AND verified_purchase_evidence IS NULL
      AND verified_order_line_id IS NULL
    )
    OR
    (
      verified_purchase
      AND verified_purchase_evidence IS NOT NULL
      AND verified_purchase_evidence='legacy_source'
      AND verified_order_line_id IS NULL
    )
    OR
    (
      verified_purchase
      AND verified_purchase_evidence IS NOT NULL
      AND verified_purchase_evidence='order_line'
      AND verified_order_line_id IS NOT NULL
    )
  ),
  ADD CONSTRAINT product_review_moderation_actor_check CHECK(
    (moderated_at IS NULL AND moderated_by_principal_id IS NULL)
    OR
    (moderated_at IS NOT NULL AND moderated_by_principal_id IS NOT NULL)
  );

CREATE UNIQUE INDEX product_review_native_customer_product_unique
  ON product_review(product_id,customer_id)
  WHERE source_kind='native_customer';

CREATE INDEX product_review_public_product_rating
  ON product_review(product_id,rating)
  WHERE publication_status='published';

CREATE INDEX product_review_admin_status_time
  ON product_review(publication_status,created_at DESC,id DESC);

CREATE TABLE product_review_moderation_history (
  id uuid PRIMARY KEY,
  review_id uuid NOT NULL REFERENCES product_review ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL
    CHECK(to_status IN ('published','pending','rejected','spam','trash')),
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 1000),
  actor_principal_id uuid REFERENCES identity_principal,
  actor_service_code text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CHECK(from_status IS NULL OR from_status IN ('published','pending','rejected','spam','trash')),
  CHECK((actor_principal_id IS NOT NULL) <> (actor_service_code IS NOT NULL))
);

CREATE INDEX product_review_moderation_history_review
  ON product_review_moderation_history(review_id,occurred_at DESC,id DESC);

CREATE TABLE product_review_reply (
  id uuid PRIMARY KEY,
  review_id uuid NOT NULL REFERENCES product_review ON DELETE CASCADE,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  publication_status text NOT NULL DEFAULT 'published'
    CHECK(publication_status IN ('published','pending','rejected','spam','trash')),
  author_kind text NOT NULL CHECK(author_kind IN ('staff','legacy_woocommerce')),
  author_display_name text NOT NULL CHECK(length(btrim(author_display_name)) BETWEEN 1 AND 200),
  reply_text text NOT NULL CHECK(length(btrim(reply_text)) BETWEEN 1 AND 4000),
  source_reply_id bigint,
  source_created_at timestamptz,
  actor_principal_id uuid REFERENCES identity_principal,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(
    (
      author_kind='staff'
      AND actor_principal_id IS NOT NULL
      AND source_reply_id IS NULL
      AND source_created_at IS NULL
    )
    OR
    (
      author_kind='legacy_woocommerce'
      AND actor_principal_id IS NULL
      AND source_reply_id IS NOT NULL
      AND source_created_at IS NOT NULL
    )
  )
);

CREATE UNIQUE INDEX product_review_reply_legacy_source_unique
  ON product_review_reply(source_reply_id)
  WHERE author_kind='legacy_woocommerce';

CREATE INDEX product_review_reply_public_review_time
  ON product_review_reply(review_id,created_at ASC,id ASC)
  WHERE publication_status='published';
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM product_review WHERE source_kind='native_customer'
  ) THEN
    RAISE EXCEPTION 'Cannot roll back reviews domain while native customer reviews exist';
  END IF;
END $$;

DROP TABLE IF EXISTS product_review_reply;
DROP TABLE IF EXISTS product_review_moderation_history;

DROP INDEX IF EXISTS product_review_admin_status_time;
DROP INDEX IF EXISTS product_review_public_product_rating;
DROP INDEX IF EXISTS product_review_native_customer_product_unique;

ALTER TABLE product_review
  DROP CONSTRAINT IF EXISTS product_review_moderation_actor_check,
  DROP CONSTRAINT IF EXISTS product_review_verified_purchase_evidence_check,
  DROP CONSTRAINT IF EXISTS product_review_source_shape_check,
  DROP CONSTRAINT IF EXISTS product_review_source_kind_check,
  DROP COLUMN IF EXISTS updated_at,
  DROP COLUMN IF EXISTS created_at,
  DROP COLUMN IF EXISTS moderated_by_principal_id,
  DROP COLUMN IF EXISTS moderated_at,
  DROP COLUMN IF EXISTS verified_order_line_id,
  DROP COLUMN IF EXISTS verified_purchase_evidence,
  DROP COLUMN IF EXISTS customer_id,
  DROP COLUMN IF EXISTS version,
  ALTER COLUMN source_review_id SET NOT NULL,
  ALTER COLUMN source_product_id SET NOT NULL,
  ALTER COLUMN source_body_html SET NOT NULL,
  ALTER COLUMN source_created_at SET NOT NULL,
  ADD CONSTRAINT product_review_source_kind_check
    CHECK(source_kind IN ('legacy_woocommerce'));
`,
    )
    .execute(db);
}
