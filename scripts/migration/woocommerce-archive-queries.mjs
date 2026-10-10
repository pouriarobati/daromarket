export const CUSTOMERS = String.raw`INSERT INTO legacy_woo.customer_revision(
 snapshot_key,source_customer_id,source_row_sha256,
 email,first_name,last_name,billing,shipping,source_created_at,source_modified_at)
 SELECT snapshot_key,source_id,row_sha256,
 NULLIF(source_payload->>'email',''),
 source_payload->>'first_name',source_payload->>'last_name',
 COALESCE(source_payload->'billing','{}'::jsonb),
 COALESCE(source_payload->'shipping','{}'::jsonb),
 source_payload->>'date_created',source_payload->>'date_modified'
 FROM woo_legacy_stage.source_record
 WHERE snapshot_key=$1 AND resource_kind='customers'
 ON CONFLICT DO NOTHING`;

export const ORDERS = String.raw`INSERT INTO legacy_woo.order_revision(
 snapshot_key,source_order_id,source_row_sha256,source_customer_id,is_guest,
 source_order_number,source_status,source_currency,subtotal_irr,discount_irr,
 shipping_irr,tax_irr,total_irr,source_created_at,source_modified_at,
 source_paid_at,source_completed_at,payment_method,payment_reference,
 billing,shipping,shipping_lines,refunds,source_customer_note)
 SELECT r.snapshot_key,r.source_id,r.row_sha256,
 NULLIF((r.source_payload->>'customer_id')::bigint,0),
 COALESCE((r.source_payload->>'customer_id')::bigint,0)=0,
 COALESCE(NULLIF(r.source_payload->>'number',''),r.source_id::text),
 r.source_payload->>'status',r.source_payload->>'currency',
 COALESCE((SELECT SUM((line.value->>'subtotal')::numeric)
  FROM jsonb_array_elements(r.source_payload->'line_items') AS line(value)),0)*10,
 (r.source_payload->>'discount_total')::numeric*10,
 (r.source_payload->>'shipping_total')::numeric*10,
 (r.source_payload->>'total_tax')::numeric*10,
 (r.source_payload->>'total')::numeric*10,
 r.source_payload->>'date_created',r.source_payload->>'date_modified',
 COALESCE(r.source_payload->>'date_paid',r.source_payload->>'date_paid_gmt'),
 COALESCE(r.source_payload->>'date_completed',r.source_payload->>'date_completed_gmt'),
 NULLIF(r.source_payload->>'payment_method',''),
 NULLIF(r.source_payload->>'transaction_id',''),
 COALESCE(r.source_payload->'billing','{}'::jsonb),
 COALESCE(r.source_payload->'shipping','{}'::jsonb),
 COALESCE(r.source_payload->'shipping_lines','[]'::jsonb),
 COALESCE(r.source_payload->'refunds','[]'::jsonb),
 NULLIF(r.source_payload->>'customer_note','')
 FROM woo_legacy_stage.source_record r
 WHERE r.snapshot_key=$1 AND r.resource_kind='orders'
 ON CONFLICT DO NOTHING`;

export const LINES = String.raw`INSERT INTO legacy_woo.order_line_revision(
 snapshot_key,source_order_id,position,source_line_id,source_product_id,
 source_variation_id,title,source_sku,quantity,
 source_unit_price_irr,subtotal_irr,total_irr,subtotal_tax_irr,total_tax_irr)
 SELECT r.snapshot_key,r.source_id,(j.ordinality-1)::integer,
 (j.value->>'id')::bigint,
 NULLIF((j.value->>'product_id')::bigint,0),
 NULLIF((j.value->>'variation_id')::bigint,0),
 j.value->>'name',NULLIF(j.value->>'sku',''),
 (j.value->>'quantity')::int,
 (j.value->>'price')::numeric*10,(j.value->>'subtotal')::numeric*10,
 (j.value->>'total')::numeric*10,
 COALESCE((j.value->>'subtotal_tax')::numeric,0)*10,
 COALESCE((j.value->>'total_tax')::numeric,0)*10
 FROM woo_legacy_stage.source_record r
 CROSS JOIN LATERAL jsonb_array_elements(r.source_payload->'line_items')
 WITH ORDINALITY j(value,ordinality)
 WHERE r.snapshot_key=$1 AND r.resource_kind='orders'
 ON CONFLICT DO NOTHING`;
