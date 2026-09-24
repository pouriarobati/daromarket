import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE product_collection_collection (
  collection_id uuid NOT NULL REFERENCES product_collection ON DELETE CASCADE,
  source_collection_id uuid NOT NULL REFERENCES product_collection ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(collection_id,source_collection_id),
  CHECK(collection_id<>source_collection_id)
);
CREATE INDEX product_collection_collection_reverse
  ON product_collection_collection(source_collection_id,collection_id);

CREATE TABLE product_collection_search_query (
  collection_id uuid NOT NULL REFERENCES product_collection ON DELETE CASCADE,
  query_text text NOT NULL CHECK(length(btrim(query_text)) BETWEEN 1 AND 200),
  normalized_query text NOT NULL CHECK(length(normalized_query) BETWEEN 1 AND 200),
  alternate_query text NOT NULL CHECK(length(alternate_query) BETWEEN 1 AND 200),
  title_prefix_pattern text NOT NULL,
  normalization_version text NOT NULL CHECK(length(normalization_version) BETWEEN 1 AND 64),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(collection_id,normalized_query)
);
CREATE INDEX product_collection_search_query_collection
  ON product_collection_search_query(collection_id);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS product_collection_search_query;
DROP TABLE IF EXISTS product_collection_collection;
`,
    )
    .execute(db);
}
