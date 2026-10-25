import { sql } from 'kysely';

// Landing content owns its colors; homepage composition continues to reference landing IDs.
// External links are explicit targets and never use a fabricated UUID.
export async function up(db) {
  await sql
    .raw(
      `
    ALTER TABLE merchandising_landing
      ADD COLUMN background_type text NOT NULL DEFAULT 'none'
        CHECK(background_type IN ('none','solid','linear_gradient','radial_gradient')),
      ADD COLUMN display_style text NOT NULL DEFAULT 'default'
        CHECK(display_style IN ('default','goal_grid','circle_rail')),
      ADD COLUMN background_color text
        CHECK(background_color IS NULL OR background_color ~ '^#[0-9A-Fa-f]{6}$'),
      ADD COLUMN gradient_from text
        CHECK(gradient_from IS NULL OR gradient_from ~ '^#[0-9A-Fa-f]{6}$'),
      ADD COLUMN gradient_to text
        CHECK(gradient_to IS NULL OR gradient_to ~ '^#[0-9A-Fa-f]{6}$'),
      ADD COLUMN gradient_angle smallint NOT NULL DEFAULT 135
        CHECK(gradient_angle BETWEEN 0 AND 360);

    ALTER TABLE merchandising_banner
      ADD COLUMN open_in_new_tab boolean NOT NULL DEFAULT false;

    ALTER TABLE merchandising_landing_item
      DROP CONSTRAINT merchandising_landing_item_target_type_check,
      ALTER COLUMN target_id DROP NOT NULL,
      ADD COLUMN target_url text,
      ADD COLUMN open_in_new_tab boolean NOT NULL DEFAULT false,
      ADD CONSTRAINT merchandising_landing_item_target_type_check
        CHECK(target_type IN ('brand','category','product_collection','external')),
      ADD CONSTRAINT merchandising_landing_item_target_shape_check
        CHECK(
          (target_type='external' AND target_id IS NULL AND target_url IS NOT NULL)
          OR
          (target_type<>'external' AND target_id IS NOT NULL AND target_url IS NULL)
        );
  `,
    )
    .execute(db);
}

// Refuse to roll back while external targets exist; do not silently lose links.
export async function down(db) {
  await sql
    .raw(
      `
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM merchandising_landing_item WHERE target_type='external') THEN
        RAISE EXCEPTION 'Move external landing targets before rolling back migration 0083';
      END IF;
    END $$;
    ALTER TABLE merchandising_landing_item
      DROP CONSTRAINT merchandising_landing_item_target_shape_check,
      DROP CONSTRAINT merchandising_landing_item_target_type_check,
      ALTER COLUMN target_id SET NOT NULL,
      ADD CONSTRAINT merchandising_landing_item_target_type_check
        CHECK(target_type IN ('brand','category','product_collection')),
      DROP COLUMN target_url,
      DROP COLUMN open_in_new_tab;
    ALTER TABLE merchandising_banner DROP COLUMN open_in_new_tab;
    ALTER TABLE merchandising_landing
      DROP COLUMN background_type,
      DROP COLUMN display_style,
      DROP COLUMN background_color,
      DROP COLUMN gradient_from,
      DROP COLUMN gradient_to,
      DROP COLUMN gradient_angle;
  `,
    )
    .execute(db);
}
