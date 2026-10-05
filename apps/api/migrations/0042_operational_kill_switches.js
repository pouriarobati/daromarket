import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
INSERT INTO feature_flag(
  id,flag_key,enabled,description,owner,reason,rollout_bps,
  environments,route_prefixes,surfaces,auth_states,
  target_customer_ids,deny_customer_ids,target_session_ids,deny_session_ids,
  target_anonymous_ids,deny_anonymous_ids,starts_at,ends_at,
  created_by_service_code,updated_by_service_code
)
VALUES
(
  gen_random_uuid(),'ops.kill.storefront.recommendations',false,
  'Emergency disable for nonessential PDP related-product recommendations',
  'storefront-operations','Seed approved operational kill switch',10000,
  ARRAY['development','test','production']::text[],'{}'::text[],'{}'::text[],
  ARRAY['anonymous','authenticated']::text[],
  '{}'::uuid[],'{}'::uuid[],'{}'::uuid[],'{}'::uuid[],'{}'::uuid[],'{}'::uuid[],
  null,null,'migration-0042','migration-0042'
),
(
  gen_random_uuid(),'ops.kill.storefront.search_autocomplete',false,
  'Emergency disable for nonessential Storefront search autocomplete',
  'storefront-operations','Seed approved operational kill switch',10000,
  ARRAY['development','test','production']::text[],'{}'::text[],'{}'::text[],
  ARRAY['anonymous','authenticated']::text[],
  '{}'::uuid[],'{}'::uuid[],'{}'::uuid[],'{}'::uuid[],'{}'::uuid[],'{}'::uuid[],
  null,null,'migration-0042','migration-0042'
),
(
  gen_random_uuid(),'ops.kill.storefront.cart_quantity_controls',false,
  'Emergency presentation fallback from inline quantity controls to Add-to-Cart action',
  'storefront-operations','Seed approved operational kill switch',10000,
  ARRAY['development','test','production']::text[],'{}'::text[],'{}'::text[],
  ARRAY['anonymous','authenticated']::text[],
  '{}'::uuid[],'{}'::uuid[],'{}'::uuid[],'{}'::uuid[],'{}'::uuid[],'{}'::uuid[],
  null,null,'migration-0042','migration-0042'
)
ON CONFLICT(flag_key) DO NOTHING;
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DELETE FROM feature_flag
WHERE flag_key IN (
  'ops.kill.storefront.recommendations',
  'ops.kill.storefront.search_autocomplete',
  'ops.kill.storefront.cart_quantity_controls'
)
AND created_by_service_code='migration-0042';
`,
    )
    .execute(db);
}
