import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE merchandising_banner
  ADD COLUMN target_mode text NOT NULL DEFAULT 'link' CHECK(target_mode IN ('link','dynamic')),
  ADD COLUMN dynamic_target_type text CHECK(dynamic_target_type IS NULL OR dynamic_target_type IN ('product_collection','brand','category','subcategory','product')),
  ADD COLUMN dynamic_target_id uuid,
  ADD COLUMN ratio text NOT NULL DEFAULT '16:9' CHECK(ratio IN ('21:9','16:9','3:1','2:1','1:1')),
  ADD CONSTRAINT merchandising_banner_target_shape CHECK(
    (target_mode='link' AND dynamic_target_type IS NULL AND dynamic_target_id IS NULL)
    OR
    (target_mode='dynamic' AND dynamic_target_type IS NOT NULL AND dynamic_target_id IS NOT NULL AND target_path IS NULL)
  );

CREATE INDEX merchandising_banner_dynamic_target
  ON merchandising_banner(dynamic_target_type,dynamic_target_id)
  WHERE target_mode='dynamic';

CREATE TABLE merchandising_banner_list (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  admin_name text NOT NULL CHECK(length(btrim(admin_name)) BETWEEN 1 AND 200),
  display_name text CHECK(display_name IS NULL OR length(btrim(display_name)) BETWEEN 1 AND 300),
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','archived')),
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal,
  created_by_service_code text,
  updated_by uuid REFERENCES identity_principal,
  updated_by_service_code text,
  CHECK(num_nonnulls(created_by,created_by_service_code)=1),
  CHECK(num_nonnulls(updated_by,updated_by_service_code)=1),
  CHECK((status='archived')=(archived_at IS NOT NULL))
);

CREATE INDEX merchandising_banner_list_browse
  ON merchandising_banner_list(status,updated_at DESC,id DESC);

CREATE TABLE merchandising_banner_list_banner (
  banner_list_id uuid NOT NULL REFERENCES merchandising_banner_list ON DELETE CASCADE,
  banner_id uuid NOT NULL REFERENCES merchandising_banner,
  position integer NOT NULL CHECK(position>=0),
  PRIMARY KEY(banner_list_id,banner_id),
  UNIQUE(banner_list_id,position) DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX merchandising_banner_list_banner_reverse
  ON merchandising_banner_list_banner(banner_id,banner_list_id);

ALTER TABLE home_section
  ADD COLUMN banner_list_id uuid REFERENCES merchandising_banner_list;

ALTER TABLE home_section
  ADD CONSTRAINT home_section_banner_list_shape CHECK(
    (section_type='banner_list' AND banner_list_id IS NOT NULL)
    OR
    (section_type<>'banner_list' AND banner_list_id IS NULL)
  ) NOT VALID;
`,
    )
    .execute(db);

  await sql
    .raw(
      `
INSERT INTO merchandising_banner_list(
  id,admin_name,display_name,status,created_by_service_code,updated_by_service_code
)
SELECT gen_random_uuid(),
       'Migrated Banner List ' || s.id::text,
       s.title,
       'active',
       'migration',
       'migration'
FROM home_section s
WHERE s.section_type='banner_list';

INSERT INTO merchandising_banner_list_banner(banner_list_id,banner_id,position)
SELECT l.id,h.banner_id,h.position
FROM merchandising_banner_list l
JOIN home_section s ON l.admin_name='Migrated Banner List ' || s.id::text
JOIN home_section_banner h ON h.section_id=s.id
WHERE s.section_type='banner_list';

UPDATE home_section s
SET banner_list_id=l.id
FROM merchandising_banner_list l
WHERE l.admin_name='Migrated Banner List ' || s.id::text
  AND s.section_type='banner_list';

ALTER TABLE home_section VALIDATE CONSTRAINT home_section_banner_list_shape;
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
ALTER TABLE home_section DROP CONSTRAINT IF EXISTS home_section_banner_list_shape;
ALTER TABLE home_section DROP COLUMN IF EXISTS banner_list_id;
DROP TABLE IF EXISTS merchandising_banner_list_banner;
DROP TABLE IF EXISTS merchandising_banner_list;
DROP INDEX IF EXISTS merchandising_banner_dynamic_target;
ALTER TABLE merchandising_banner DROP CONSTRAINT IF EXISTS merchandising_banner_target_shape;
ALTER TABLE merchandising_banner
  DROP COLUMN IF EXISTS ratio,
  DROP COLUMN IF EXISTS dynamic_target_id,
  DROP COLUMN IF EXISTS dynamic_target_type,
  DROP COLUMN IF EXISTS target_mode;
`,
    )
    .execute(db);
}
