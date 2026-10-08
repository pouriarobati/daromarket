import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE content_author (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 160),
  slug text NOT NULL UNIQUE CHECK(length(btrim(slug)) BETWEEN 1 AND 180),
  bio text CHECK(bio IS NULL OR length(bio)<=4000),
  credentials text CHECK(credentials IS NULL OR length(credentials)<=1000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal,
  updated_by uuid REFERENCES identity_principal
);

CREATE TABLE content_category (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 120),
  slug text NOT NULL UNIQUE CHECK(length(btrim(slug)) BETWEEN 1 AND 180),
  description text CHECK(description IS NULL OR length(description)<=2000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal,
  updated_by uuid REFERENCES identity_principal
);

CREATE TABLE content_tag (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 120),
  slug text NOT NULL UNIQUE CHECK(length(btrim(slug)) BETWEEN 1 AND 180),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal,
  updated_by uuid REFERENCES identity_principal
);

CREATE TABLE content_article (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 300),
  slug text NOT NULL UNIQUE CHECK(length(btrim(slug)) BETWEEN 1 AND 180),
  excerpt text NOT NULL CHECK(length(btrim(excerpt)) BETWEEN 1 AND 1000),
  content_blocks jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(content_blocks)='array'),
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','scheduled','published','archived')),
  featured boolean NOT NULL DEFAULT false,
  featured_media_asset_id uuid REFERENCES media_asset(id),
  author_id uuid REFERENCES content_author(id),
  reviewer_id uuid REFERENCES content_author(id),
  seo_title text CHECK(seo_title IS NULL OR length(seo_title)<=300),
  seo_description text CHECK(seo_description IS NULL OR length(seo_description)<=500),
  canonical_url text CHECK(canonical_url IS NULL OR length(canonical_url)<=2048),
  robots_index boolean NOT NULL DEFAULT true,
  robots_follow boolean NOT NULL DEFAULT true,
  og_title text CHECK(og_title IS NULL OR length(og_title)<=300),
  og_description text CHECK(og_description IS NULL OR length(og_description)<=500),
  og_media_asset_id uuid REFERENCES media_asset(id),
  scheduled_at timestamptz,
  published_at timestamptz,
  last_reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal,
  updated_by uuid REFERENCES identity_principal,
  CHECK(status<>'scheduled' OR scheduled_at IS NOT NULL),
  CHECK(status<>'published' OR published_at IS NOT NULL),
  CHECK(reviewer_id IS NULL OR reviewer_id<>author_id)
);

CREATE INDEX content_article_admin_list
  ON content_article(status,updated_at DESC,id DESC);
CREATE INDEX content_article_public_list
  ON content_article(published_at DESC,id DESC)
  WHERE status='published';
CREATE INDEX content_article_featured_public
  ON content_article(featured,published_at DESC,id DESC)
  WHERE status='published' AND featured;

CREATE TABLE content_article_category (
  article_id uuid NOT NULL REFERENCES content_article(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES content_category(id),
  position integer NOT NULL DEFAULT 0 CHECK(position>=0),
  PRIMARY KEY(article_id,category_id),
  UNIQUE(article_id,position)
);
CREATE INDEX content_article_category_lookup
  ON content_article_category(category_id,article_id);

CREATE TABLE content_article_tag (
  article_id uuid NOT NULL REFERENCES content_article(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES content_tag(id),
  position integer NOT NULL DEFAULT 0 CHECK(position>=0),
  PRIMARY KEY(article_id,tag_id),
  UNIQUE(article_id,position)
);
CREATE INDEX content_article_tag_lookup ON content_article_tag(tag_id,article_id);

CREATE TABLE content_article_revision (
  id uuid PRIMARY KEY,
  article_id uuid NOT NULL REFERENCES content_article(id) ON DELETE CASCADE,
  article_version bigint NOT NULL CHECK(article_version>0),
  snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
  actor_principal_id uuid REFERENCES identity_principal,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX content_article_revision_history
  ON content_article_revision(article_id,article_version DESC,id DESC);

CREATE TABLE content_article_redirect (
  id uuid PRIMARY KEY,
  article_id uuid NOT NULL REFERENCES content_article(id) ON DELETE CASCADE,
  previous_slug text NOT NULL UNIQUE CHECK(length(btrim(previous_slug)) BETWEEN 1 AND 180),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal
);

ALTER TABLE home_section
  ADD COLUMN readings_source text
    CHECK(readings_source IS NULL OR readings_source IN ('latest','manual','category','tag','featured')),
  ADD COLUMN reading_category_id uuid REFERENCES content_category(id),
  ADD COLUMN reading_tag_id uuid REFERENCES content_tag(id);

CREATE TABLE home_section_article (
  section_id uuid NOT NULL REFERENCES home_section(id) ON DELETE CASCADE,
  article_id uuid NOT NULL REFERENCES content_article(id),
  position integer NOT NULL CHECK(position>=0),
  PRIMARY KEY(section_id,article_id),
  UNIQUE(section_id,position)
);

ALTER TABLE home_section DROP CONSTRAINT IF EXISTS home_section_section_type_check;
ALTER TABLE home_section
  ADD CONSTRAINT home_section_section_type_check
  CHECK(section_type IN (
    'mega_banner','banner','banner_list','product_collection','landing_row',
    'category_row','brand_row','readings'
  ));
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
ALTER TABLE home_section DROP CONSTRAINT IF EXISTS home_section_section_type_check;
ALTER TABLE home_section
  ADD CONSTRAINT home_section_section_type_check
  CHECK(section_type IN (
    'mega_banner','banner','banner_list','product_collection','landing_row',
    'category_row','brand_row'
  ));
DROP TABLE IF EXISTS home_section_article;
ALTER TABLE home_section
  DROP COLUMN IF EXISTS reading_tag_id,
  DROP COLUMN IF EXISTS reading_category_id,
  DROP COLUMN IF EXISTS readings_source;
DROP TABLE IF EXISTS content_article_redirect;
DROP TABLE IF EXISTS content_article_revision;
DROP TABLE IF EXISTS content_article_tag;
DROP TABLE IF EXISTS content_article_category;
DROP TABLE IF EXISTS content_article;
DROP TABLE IF EXISTS content_tag;
DROP TABLE IF EXISTS content_category;
DROP TABLE IF EXISTS content_author;
`,
    )
    .execute(db);
}
