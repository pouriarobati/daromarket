export const PREFLIGHTORDERS = String.raw`WITH fields AS (
 SELECT source_payload j FROM woo_legacy_stage.source_record
 WHERE snapshot_key=$1 AND resource_kind='orders'
)
SELECT count(*)::int n FROM fields
WHERE j->>'currency'<>'IRT' OR COALESCE(j->>'status','')=''
 OR (j->>'customer_id') !~ '^[0-9]+$'
 OR (j->>'total') !~ '^[0-9]+(\.[0-9]{1,6})?$'
 OR (j->>'total_tax') !~ '^[0-9]+(\.[0-9]{1,6})?$'
 OR (j->>'shipping_total') !~ '^[0-9]+(\.[0-9]{1,6})?$'
 OR (j->>'discount_total') !~ '^[0-9]+(\.[0-9]{1,6})?$'
 OR jsonb_typeof(j->'line_items')<>'array'
 OR jsonb_typeof(j->'billing')<>'object'
 OR jsonb_typeof(j->'shipping')<>'object'
 OR jsonb_typeof(j->'shipping_lines')<>'array'
 OR jsonb_typeof(j->'refunds')<>'array'
 OR (CASE WHEN j->>'total' ~ '^[0-9]+(\.[0-9]{1,6})?$'
  THEN ((j->>'total')::numeric*10)%1<>0 ELSE true END)
 OR (CASE WHEN j->>'total_tax' ~ '^[0-9]+(\.[0-9]{1,6})?$'
  THEN ((j->>'total_tax')::numeric*10)%1<>0 ELSE true END)
 OR (CASE WHEN j->>'shipping_total' ~ '^[0-9]+(\.[0-9]{1,6})?$'
  THEN ((j->>'shipping_total')::numeric*10)%1<>0 ELSE true END)
 OR (CASE WHEN j->>'discount_total' ~ '^[0-9]+(\.[0-9]{1,6})?$'
  THEN ((j->>'discount_total')::numeric*10)%1<>0 ELSE true END)`;

export const PREFLIGHTLINES = String.raw`SELECT count(*)::int n FROM woo_legacy_stage.source_record r
CROSS JOIN LATERAL jsonb_array_elements(r.source_payload->'line_items') AS j
WHERE r.snapshot_key=$1 AND r.resource_kind='orders'
AND ((j->>'id') !~ '^[1-9][0-9]*$'
 OR (j->>'quantity') !~ '^[1-9][0-9]*$'
 OR COALESCE(length(btrim(j->>'name')),0)=0
 OR (j->>'price') !~ '^[0-9]+(\.[0-9]{1,6})?$'
 OR (j->>'subtotal') !~ '^[0-9]+(\.[0-9]{1,6})?$'
 OR (j->>'total') !~ '^[0-9]+(\.[0-9]{1,6})?$'
 OR COALESCE(j->>'subtotal_tax','0') !~ '^[0-9]+(\.[0-9]{1,6})?$'
 OR COALESCE(j->>'total_tax','0') !~ '^[0-9]+(\.[0-9]{1,6})?$'
 OR (CASE WHEN j->>'price' ~ '^[0-9]+(\.[0-9]{1,6})?$'
  THEN ((j->>'price')::numeric*10)%1<>0 ELSE true END)
 OR (CASE WHEN j->>'subtotal' ~ '^[0-9]+(\.[0-9]{1,6})?$'
  THEN ((j->>'subtotal')::numeric*10)%1<>0 ELSE true END)
 OR (CASE WHEN j->>'total' ~ '^[0-9]+(\.[0-9]{1,6})?$'
  THEN ((j->>'total')::numeric*10)%1<>0 ELSE true END)
 OR (CASE WHEN COALESCE(j->>'subtotal_tax','0') ~ '^[0-9]+(\.[0-9]{1,6})?$'
  THEN (COALESCE(j->>'subtotal_tax','0')::numeric*10)%1<>0 ELSE true END)
 OR (CASE WHEN COALESCE(j->>'total_tax','0') ~ '^[0-9]+(\.[0-9]{1,6})?$'
  THEN (COALESCE(j->>'total_tax','0')::numeric*10)%1<>0 ELSE true END))`;

export const VERIFY = String.raw`SELECT
 (SELECT count(*)::int FROM legacy_woo.customer_revision WHERE snapshot_key=$1) customers,
 (SELECT count(*)::int FROM legacy_woo.order_revision WHERE snapshot_key=$1) orders,
 (SELECT count(*)::int FROM legacy_woo.order_line_revision WHERE snapshot_key=$1) lines,
 (SELECT count(*)::int FROM legacy_woo.customer_revision x
  JOIN woo_legacy_stage.source_record r ON r.snapshot_key=x.snapshot_key
   AND r.resource_kind='customers' AND r.source_id=x.source_customer_id
  WHERE x.snapshot_key=$1 AND x.source_row_sha256<>r.row_sha256) customer_hash_conflicts,
 (SELECT count(*)::int FROM legacy_woo.order_revision x
  JOIN woo_legacy_stage.source_record r ON r.snapshot_key=x.snapshot_key
   AND r.resource_kind='orders' AND r.source_id=x.source_order_id
  WHERE x.snapshot_key=$1 AND x.source_row_sha256<>r.row_sha256) order_hash_conflicts,
 (SELECT count(*)::int FROM legacy_woo.customer_revision WHERE snapshot_key=$1
  AND (verified_mobile_claim OR auth_link_allowed)) unsafe_identity,
 (SELECT count(*)::int FROM legacy_woo.order_revision WHERE snapshot_key=$1
  AND (operational_apply_allowed OR payment_reconciled OR fulfillment_reconciled)) unsafe_operations,
 (SELECT count(*)::int FROM legacy_woo.order_revision WHERE snapshot_key=$1 AND is_guest) guest_orders,
 (SELECT COALESCE(SUM(total_irr),0)::text FROM legacy_woo.order_revision WHERE snapshot_key=$1) total_irr`;

export const VERIFYLINES = String.raw`SELECT count(*)::int n
FROM legacy_woo.order_line_revision x
JOIN woo_legacy_stage.source_record r
  ON r.snapshot_key=x.snapshot_key
 AND r.resource_kind='orders'
 AND r.source_id=x.source_order_id
JOIN LATERAL jsonb_array_elements(r.source_payload->'line_items')
 WITH ORDINALITY AS item(value,ordinality) ON x.position=(item.ordinality-1)
WHERE x.snapshot_key=$1 AND (
 x.source_line_id<>(item.value->>'id')::bigint
 OR x.source_product_id IS DISTINCT FROM nullif((item.value->>'product_id')::bigint,0)
 OR x.source_variation_id IS DISTINCT FROM nullif((item.value->>'variation_id')::bigint,0)
 OR x.title IS DISTINCT FROM item.value->>'name'
 OR x.source_sku IS DISTINCT FROM nullif(item.value->>'sku','')
 OR x.quantity<>(item.value->>'quantity')::integer
 OR x.source_unit_price_irr<>(item.value->>'price')::numeric*10
 OR x.subtotal_irr<>(item.value->>'subtotal')::numeric*10
 OR x.total_irr<>(item.value->>'total')::numeric*10
 OR x.subtotal_tax_irr<>coalesce((item.value->>'subtotal_tax')::numeric,0)*10
 OR x.total_tax_irr<>coalesce((item.value->>'total_tax')::numeric,0)*10
)`;
