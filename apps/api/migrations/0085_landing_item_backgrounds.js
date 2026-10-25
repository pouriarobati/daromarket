import { sql } from 'kysely';

// Each landing card owns its optional surface, independently of the parent landing section.
export async function up(db) {
  await sql
    .raw(
      `
    ALTER TABLE merchandising_landing_item
      ADD COLUMN background_type text NOT NULL DEFAULT 'none'
        CHECK (background_type IN ('none','solid','linear_gradient','radial_gradient')),
      ADD COLUMN background_color text
        CHECK (background_color IS NULL OR background_color ~ '^#[0-9A-Fa-f]{6}$'),
      ADD COLUMN gradient_from text
        CHECK (gradient_from IS NULL OR gradient_from ~ '^#[0-9A-Fa-f]{6}$'),
      ADD COLUMN gradient_to text
        CHECK (gradient_to IS NULL OR gradient_to ~ '^#[0-9A-Fa-f]{6}$'),
      ADD COLUMN gradient_angle smallint NOT NULL DEFAULT 135
        CHECK (gradient_angle BETWEEN 0 AND 360);
  `,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
    DO $$ BEGIN
      IF EXISTS (
        SELECT 1 FROM merchandising_landing_item
        WHERE background_type <> 'none'
      ) THEN
        RAISE EXCEPTION 'Landing item backgrounds must be reset before migration 0085 rollback';
      END IF;
    END $$;
    ALTER TABLE merchandising_landing_item
      DROP COLUMN background_type,
      DROP COLUMN background_color,
      DROP COLUMN gradient_from,
      DROP COLUMN gradient_to,
      DROP COLUMN gradient_angle;
  `,
    )
    .execute(db);
}
