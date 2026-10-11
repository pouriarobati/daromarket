import { sql } from 'kysely';

/*
 * The legacy payload is deliberately separate from editorial blocks.
 * No WordPress HTML, metadata, or source identity is discarded during import.
 * Imported HTML is immutable evidence; public output uses separately sanitized markup.
 */
export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE content_article_wordpress_legacy (
  wordpress_id bigint PRIMARY KEY CHECK(wordpress_id > 0),
  article_id uuid NOT NULL UNIQUE REFERENCES content_article(id) ON DELETE RESTRICT,
  legacy_url text NOT NULL UNIQUE CHECK(length(legacy_url) <= 2048),
  legacy_slug text NOT NULL,
  wordpress_modified_at timestamptz NOT NULL,
  wordpress_content_html text NOT NULL,
  public_content_html text NOT NULL,
  wordpress_seo jsonb NOT NULL CHECK(jsonb_typeof(wordpress_seo)='object'),
  wordpress_payload jsonb NOT NULL CHECK(jsonb_typeof(wordpress_payload)='object'),
  featured_url text,
  source_sha256 text NOT NULL CHECK(length(source_sha256)=64),
  imported_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX content_article_wordpress_legacy_article ON content_article_wordpress_legacy(article_id);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql.raw('DROP TABLE content_article_wordpress_legacy').execute(db);
}
