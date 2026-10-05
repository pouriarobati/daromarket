import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE storefront_analytics_event
  ADD COLUMN dedupe_key text
  CHECK (
    dedupe_key IS NULL
    OR (
      length(dedupe_key) BETWEEN 1 AND 160
      AND dedupe_key ~ '^[A-Za-z0-9:._-]+$'
    )
  );

CREATE UNIQUE INDEX storefront_analytics_event_semantic_dedupe
  ON storefront_analytics_event(session_id,event_type,dedupe_key)
  WHERE dedupe_key IS NOT NULL;

CREATE INDEX storefront_analytics_checkout_step_time
  ON storefront_analytics_event((properties->>'step'),occurred_at DESC,session_id)
  WHERE event_type='checkout_step';
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP INDEX IF EXISTS storefront_analytics_checkout_step_time;
DROP INDEX IF EXISTS storefront_analytics_event_semantic_dedupe;
ALTER TABLE storefront_analytics_event DROP COLUMN IF EXISTS dedupe_key;
`,
    )
    .execute(db);
}
