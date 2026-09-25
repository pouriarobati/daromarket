import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE search_query_event (
  id uuid PRIMARY KEY,
  normalized_query text NOT NULL CHECK(length(normalized_query)<=200),
  query_state text NOT NULL CHECK(query_state IN ('results','no_results')),
  result_count integer NOT NULL CHECK(result_count>=0),
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CHECK(jsonb_typeof(filters)='object')
);
CREATE INDEX search_query_event_time_idx
  ON search_query_event(occurred_at DESC,id DESC);
CREATE INDEX search_query_event_zero_idx
  ON search_query_event(occurred_at DESC)
  WHERE query_state='no_results';
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS search_query_event;
`,
    )
    .execute(db);
}
