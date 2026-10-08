import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE product
  ADD COLUMN sale_channel_mode text NOT NULL DEFAULT 'online_and_in_store'
    CHECK(sale_channel_mode IN ('online_and_in_store','in_store_only','inherit_from_category'));

ALTER TABLE category
  ADD COLUMN sale_channel_policy text NOT NULL DEFAULT 'inherit'
    CHECK(sale_channel_policy IN ('inherit','online_and_in_store','in_store_only'));

CREATE TABLE store_commerce_policy (
  id text PRIMARY KEY CHECK(id='default'),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  global_sale_channel text NOT NULL
    CHECK(global_sale_channel IN ('online_and_in_store','in_store_only')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO store_commerce_policy(id,global_sale_channel)
VALUES('default','online_and_in_store');

CREATE INDEX category_sale_channel_parent
  ON category(parent_id,id);

CREATE OR REPLACE FUNCTION resolve_product_sale_channel(target_product_id uuid)
RETURNS TABLE(
  effective_channel text,
  source text,
  source_category_id uuid
)
LANGUAGE sql
STABLE
AS $$
  WITH RECURSIVE product_policy AS (
    SELECT p.sale_channel_mode,p.primary_category_id
    FROM product p
    WHERE p.id=target_product_id
  ),
  category_chain AS (
    SELECT c.id,c.parent_id,c.sale_channel_policy,0 AS depth
    FROM category c
    JOIN product_policy pp ON pp.primary_category_id=c.id
    UNION ALL
    SELECT parent.id,parent.parent_id,parent.sale_channel_policy,child.depth+1
    FROM category_chain child
    JOIN category parent ON parent.id=child.parent_id
    WHERE child.depth<100
  ),
  category_choice AS (
    SELECT id,sale_channel_policy,depth
    FROM category_chain
    WHERE sale_channel_policy<>'inherit'
    ORDER BY depth,id
    LIMIT 1
  )
  SELECT
    CASE
      WHEN pp.sale_channel_mode='online_and_in_store' THEN 'online_and_in_store'
      WHEN pp.sale_channel_mode='in_store_only' THEN 'in_store_only'
      ELSE COALESCE(cc.sale_channel_policy,scp.global_sale_channel)
    END AS effective_channel,
    CASE
      WHEN pp.sale_channel_mode<>'inherit_from_category' THEN 'product'
      WHEN cc.id IS NULL THEN 'global'
      WHEN cc.depth=0 THEN 'primary_category'
      ELSE 'ancestor_category'
    END AS source,
    CASE
      WHEN pp.sale_channel_mode='inherit_from_category' THEN cc.id
      ELSE NULL
    END AS source_category_id
  FROM product_policy pp
  CROSS JOIN store_commerce_policy scp
  LEFT JOIN category_choice cc ON true
  WHERE scp.id='default';
$$;
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP FUNCTION IF EXISTS resolve_product_sale_channel(uuid);
DROP INDEX IF EXISTS category_sale_channel_parent;
DROP TABLE IF EXISTS store_commerce_policy;
ALTER TABLE category DROP COLUMN IF EXISTS sale_channel_policy;
ALTER TABLE product DROP COLUMN IF EXISTS sale_channel_mode;
`,
    )
    .execute(db);
}
