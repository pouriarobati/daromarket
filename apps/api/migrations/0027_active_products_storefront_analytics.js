import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE product ADD COLUMN active boolean NOT NULL DEFAULT true;
UPDATE product SET active=(status<>'archived');
CREATE INDEX product_active_list ON product(active,updated_at DESC,id DESC);
CREATE INDEX search_document_product_title_trgm
  ON search_document USING gin (title_normalized gin_trgm_ops)
  WHERE resource_kind='product';

CREATE TABLE storefront_analytics_event (
  id uuid PRIMARY KEY,
  event_type text NOT NULL CHECK(event_type IN (
    'page_view','product_impression','product_click','product_view',
    'add_to_cart','remove_from_cart','cart_view','checkout_start',
    'checkout_step','purchase','promotion_impression','promotion_click',
    'collection_impression','collection_click','search_result_click'
  )),
  session_id uuid NOT NULL,
  resource_id uuid,
  path text NOT NULL CHECK(length(path) BETWEEN 1 AND 1000 AND left(path,1)='/'),
  properties jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(properties)='object'),
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX storefront_analytics_event_type_time
  ON storefront_analytics_event(event_type,occurred_at DESC,id DESC);
CREATE INDEX storefront_analytics_event_session_time
  ON storefront_analytics_event(session_id,occurred_at DESC,id DESC);
CREATE INDEX storefront_analytics_event_resource_time
  ON storefront_analytics_event(resource_id,event_type,occurred_at DESC)
  WHERE resource_id IS NOT NULL;
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS storefront_analytics_event;
DROP INDEX IF EXISTS search_document_product_title_trgm;
DROP INDEX IF EXISTS product_active_list;
ALTER TABLE product DROP COLUMN IF EXISTS active;
`,
    )
    .execute(db);
}
