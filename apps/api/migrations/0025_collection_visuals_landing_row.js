import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE product_collection
  ADD COLUMN background_type text NOT NULL DEFAULT 'none' CHECK(background_type IN ('none','solid','linear_gradient','radial_gradient')),
  ADD COLUMN background_color text CHECK(background_color IS NULL OR background_color ~ '^#[0-9A-Fa-f]{6}$'),
  ADD COLUMN gradient_from text CHECK(gradient_from IS NULL OR gradient_from ~ '^#[0-9A-Fa-f]{6}$'),
  ADD COLUMN gradient_to text CHECK(gradient_to IS NULL OR gradient_to ~ '^#[0-9A-Fa-f]{6}$'),
  ADD COLUMN gradient_angle smallint NOT NULL DEFAULT 135 CHECK(gradient_angle BETWEEN 0 AND 360),
  ADD COLUMN lead_media_asset_id uuid REFERENCES media_asset;

ALTER TABLE merchandising_landing
  RENAME COLUMN title TO display_name;
ALTER TABLE merchandising_landing
  ALTER COLUMN display_name DROP NOT NULL,
  ALTER COLUMN target_path DROP NOT NULL;

CREATE TABLE merchandising_landing_item (
  id uuid PRIMARY KEY,
  landing_id uuid NOT NULL REFERENCES merchandising_landing ON DELETE CASCADE,
  target_type text NOT NULL CHECK(target_type IN ('brand','category','product_collection')),
  target_id uuid NOT NULL,
  title text CHECK(title IS NULL OR length(btrim(title)) BETWEEN 1 AND 300),
  media_asset_id uuid NOT NULL REFERENCES media_asset,
  position integer NOT NULL CHECK(position >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(landing_id,position) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX merchandising_landing_item_target ON merchandising_landing_item(target_type,target_id);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS merchandising_landing_item;
UPDATE merchandising_landing SET display_name=coalesce(display_name,admin_name),target_path=coalesce(target_path,'/');
ALTER TABLE merchandising_landing ALTER COLUMN display_name SET NOT NULL, ALTER COLUMN target_path SET NOT NULL;
ALTER TABLE merchandising_landing RENAME COLUMN display_name TO title;
ALTER TABLE product_collection
  DROP COLUMN lead_media_asset_id,
  DROP COLUMN gradient_angle,
  DROP COLUMN gradient_to,
  DROP COLUMN gradient_from,
  DROP COLUMN background_color,
  DROP COLUMN background_type;
`,
    )
    .execute(db);
}
