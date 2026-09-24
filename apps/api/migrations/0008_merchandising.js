import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE product_collection (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  admin_name text NOT NULL CHECK(length(btrim(admin_name)) BETWEEN 1 AND 200),
  display_name text CHECK(display_name IS NULL OR length(btrim(display_name)) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','archived')),
  sort_mode text NOT NULL DEFAULT 'newest' CHECK(sort_mode IN ('manual','newest','price_asc','price_desc','discount_desc','name_asc')),
  min_discount_percent smallint CHECK(min_discount_percent BETWEEN 0 AND 100),
  max_discount_percent smallint CHECK(max_discount_percent BETWEEN 0 AND 100),
  include_descendant_categories boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal,
  created_by_service_code text,
  updated_by uuid REFERENCES identity_principal,
  updated_by_service_code text,
  CHECK(num_nonnulls(created_by,created_by_service_code)=1),
  CHECK(num_nonnulls(updated_by,updated_by_service_code)=1),
  CHECK(min_discount_percent IS NULL OR max_discount_percent IS NULL OR min_discount_percent<=max_discount_percent),
  CHECK((status='archived')=(archived_at IS NOT NULL))
);
CREATE INDEX product_collection_browse ON product_collection(status,updated_at DESC,id DESC);

CREATE TABLE product_collection_product (
  collection_id uuid NOT NULL REFERENCES product_collection ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES product,
  position integer NOT NULL CHECK(position>=0),
  added_at timestamptz NOT NULL DEFAULT now(),
  added_by uuid NOT NULL REFERENCES identity_principal,
  PRIMARY KEY(collection_id,product_id),
  UNIQUE(collection_id,position) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX product_collection_product_reverse ON product_collection_product(product_id,collection_id);

CREATE TABLE product_collection_brand (
  collection_id uuid NOT NULL REFERENCES product_collection ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES brand,
  PRIMARY KEY(collection_id,brand_id)
);
CREATE INDEX product_collection_brand_reverse ON product_collection_brand(brand_id,collection_id);

CREATE TABLE product_collection_category (
  collection_id uuid NOT NULL REFERENCES product_collection ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES category,
  PRIMARY KEY(collection_id,category_id)
);
CREATE INDEX product_collection_category_reverse ON product_collection_category(category_id,collection_id);

CREATE TABLE merchandising_banner (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  admin_name text NOT NULL CHECK(length(btrim(admin_name)) BETWEEN 1 AND 200),
  title text CHECK(title IS NULL OR length(btrim(title)) BETWEEN 1 AND 300),
  media_asset_id uuid REFERENCES media_asset,
  alt_text text NOT NULL DEFAULT '' CHECK(length(alt_text)<=500),
  target_path text CHECK(target_path IS NULL OR (target_path LIKE '/%' AND length(target_path)<=2000)),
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
CREATE INDEX merchandising_banner_browse ON merchandising_banner(status,updated_at DESC,id DESC);

CREATE TABLE merchandising_landing (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  admin_name text NOT NULL CHECK(length(btrim(admin_name)) BETWEEN 1 AND 200),
  title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 300),
  subtitle text CHECK(subtitle IS NULL OR length(subtitle)<=500),
  media_asset_id uuid REFERENCES media_asset,
  target_path text NOT NULL CHECK(target_path LIKE '/%' AND length(target_path)<=2000),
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
CREATE INDEX merchandising_landing_browse ON merchandising_landing(status,updated_at DESC,id DESC);

CREATE TABLE home_template (
  id uuid PRIMARY KEY,
  code text NOT NULL UNIQUE CHECK(code ~ '^[a-z][a-z0-9_-]{0,63}$'),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  draft_revision_id uuid,
  published_revision_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal,
  created_by_service_code text,
  updated_by uuid REFERENCES identity_principal,
  updated_by_service_code text,
  CHECK(num_nonnulls(created_by,created_by_service_code)=1),
  CHECK(num_nonnulls(updated_by,updated_by_service_code)=1)
);

CREATE TABLE home_template_revision (
  id uuid PRIMARY KEY,
  template_id uuid NOT NULL REFERENCES home_template ON DELETE CASCADE,
  revision_number bigint NOT NULL CHECK(revision_number>0),
  state text NOT NULL CHECK(state IN ('draft','published','superseded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal,
  created_by_service_code text,
  published_at timestamptz,
  published_by uuid REFERENCES identity_principal,
  CHECK(num_nonnulls(created_by,created_by_service_code)=1),
  CHECK((state='draft')=(published_at IS NULL)),
  UNIQUE(template_id,revision_number),
  UNIQUE(id,template_id)
);

ALTER TABLE home_template
  ADD CONSTRAINT home_template_draft_revision_fk FOREIGN KEY(draft_revision_id,id)
    REFERENCES home_template_revision(id,template_id) DEFERRABLE INITIALLY DEFERRED,
  ADD CONSTRAINT home_template_published_revision_fk FOREIGN KEY(published_revision_id,id)
    REFERENCES home_template_revision(id,template_id) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE home_section (
  id uuid PRIMARY KEY,
  revision_id uuid NOT NULL REFERENCES home_template_revision ON DELETE CASCADE,
  section_type text NOT NULL CHECK(section_type IN ('mega_banner','banner','banner_list','product_collection','landing_row','category_row','brand_row')),
  title text CHECK(title IS NULL OR length(btrim(title)) BETWEEN 1 AND 300),
  position integer NOT NULL CHECK(position>=0),
  enabled boolean NOT NULL DEFAULT true,
  max_items integer CHECK(max_items BETWEEN 1 AND 100),
  product_collection_id uuid REFERENCES product_collection,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK((section_type='product_collection')=(product_collection_id IS NOT NULL)),
  UNIQUE(revision_id,position),
  UNIQUE(id,revision_id)
);

CREATE TABLE home_section_banner (
  section_id uuid NOT NULL REFERENCES home_section ON DELETE CASCADE,
  banner_id uuid NOT NULL REFERENCES merchandising_banner,
  position integer NOT NULL CHECK(position>=0),
  PRIMARY KEY(section_id,banner_id),
  UNIQUE(section_id,position) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE home_section_landing (
  section_id uuid NOT NULL REFERENCES home_section ON DELETE CASCADE,
  landing_id uuid NOT NULL REFERENCES merchandising_landing,
  position integer NOT NULL CHECK(position>=0),
  PRIMARY KEY(section_id,landing_id),
  UNIQUE(section_id,position) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE home_section_brand (
  section_id uuid NOT NULL REFERENCES home_section ON DELETE CASCADE,
  brand_id uuid NOT NULL REFERENCES brand,
  position integer NOT NULL CHECK(position>=0),
  PRIMARY KEY(section_id,brand_id),
  UNIQUE(section_id,position) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE home_section_category (
  section_id uuid NOT NULL REFERENCES home_section ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES category,
  position integer NOT NULL CHECK(position>=0),
  PRIMARY KEY(section_id,category_id),
  UNIQUE(section_id,position) DEFERRABLE INITIALLY DEFERRED
);

WITH template AS (
  INSERT INTO home_template(id,code,created_by_service_code,updated_by_service_code)
  VALUES(gen_random_uuid(),'homepage','migration','migration')
  RETURNING id
), revision AS (
  INSERT INTO home_template_revision(id,template_id,revision_number,state,created_by_service_code)
  SELECT gen_random_uuid(),id,1,'draft','migration' FROM template
  RETURNING id,template_id
)
UPDATE home_template t
SET draft_revision_id=r.id
FROM revision r
WHERE t.id=r.template_id;
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS home_section_category;
DROP TABLE IF EXISTS home_section_brand;
DROP TABLE IF EXISTS home_section_landing;
DROP TABLE IF EXISTS home_section_banner;
DROP TABLE IF EXISTS home_section;
ALTER TABLE home_template DROP CONSTRAINT IF EXISTS home_template_draft_revision_fk;
ALTER TABLE home_template DROP CONSTRAINT IF EXISTS home_template_published_revision_fk;
DROP TABLE IF EXISTS home_template_revision;
DROP TABLE IF EXISTS home_template;
DROP TABLE IF EXISTS merchandising_landing;
DROP TABLE IF EXISTS merchandising_banner;
DROP TABLE IF EXISTS product_collection_category;
DROP TABLE IF EXISTS product_collection_brand;
DROP TABLE IF EXISTS product_collection_product;
DROP TABLE IF EXISTS product_collection;
`,
    )
    .execute(db);
}
