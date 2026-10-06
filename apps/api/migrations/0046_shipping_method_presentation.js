import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE shipping_method
  ADD COLUMN description text,
  ADD COLUMN icon_media_asset_id uuid REFERENCES media_asset,
  ADD COLUMN sort_order integer NOT NULL DEFAULT 0 CHECK(sort_order BETWEEN 0 AND 10000),
  ADD CONSTRAINT shipping_method_description_length
    CHECK(description IS NULL OR length(btrim(description)) BETWEEN 1 AND 1000);

CREATE INDEX shipping_method_active_sort
  ON shipping_method(status,sort_order,name,id);

ALTER TABLE checkout_quote
  ADD COLUMN shipping_method_description text;

ALTER TABLE commerce_order
  ADD COLUMN shipping_method_description text;
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
ALTER TABLE commerce_order
  DROP COLUMN IF EXISTS shipping_method_description;

ALTER TABLE checkout_quote
  DROP COLUMN IF EXISTS shipping_method_description;

DROP INDEX IF EXISTS shipping_method_active_sort;
ALTER TABLE shipping_method
  DROP CONSTRAINT IF EXISTS shipping_method_description_length,
  DROP COLUMN IF EXISTS sort_order,
  DROP COLUMN IF EXISTS icon_media_asset_id,
  DROP COLUMN IF EXISTS description;
`,
    )
    .execute(db);
}
