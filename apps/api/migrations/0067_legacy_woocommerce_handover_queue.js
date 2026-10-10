export const LEGACY_HANDOVER_DDL =
  "\nCREATE TABLE IF NOT EXISTS legacy_woo.handover_queue (\n source_order_id bigint PRIMARY KEY CHECK(source_order_id>0),\n snapshot_key char(64) NOT NULL,\n source_row_sha256 char(64) NOT NULL CHECK(source_row_sha256 ~ '^[0-9a-f]{64}$'),\n source_status text NOT NULL,\n source_customer_id bigint,\n guest_order boolean NOT NULL,\n source_modified_at text,\n requires_status_approval boolean NOT NULL,\n requires_payment_evidence boolean NOT NULL,\n requires_fulfillment_evidence boolean NOT NULL,\n reviewed_state text NOT NULL DEFAULT 'pending'\n    CHECK(reviewed_state='pending'),\n operational_owner text NOT NULL DEFAULT 'woocommerce'\n    CHECK(operational_owner='woocommerce'),\n created_at timestamptz NOT NULL DEFAULT now(),\n updated_at timestamptz NOT NULL DEFAULT now(),\n FOREIGN KEY(snapshot_key,source_order_id)\n  REFERENCES legacy_woo.order_revision(snapshot_key,source_order_id)\n);\nCREATE INDEX IF NOT EXISTS legacy_woo_handover_flags\n ON legacy_woo.handover_queue(requires_payment_evidence,requires_fulfillment_evidence,source_status);\nCREATE TABLE IF NOT EXISTS legacy_woo.handover_revision_history (\n source_order_id bigint NOT NULL CHECK(source_order_id>0),\n snapshot_key char(64) NOT NULL,\n source_row_sha256 char(64) NOT NULL CHECK(source_row_sha256 ~ '^[0-9a-f]{64}$'),\n source_status text NOT NULL,\n recorded_at timestamptz NOT NULL DEFAULT now(),\n PRIMARY KEY(source_order_id,snapshot_key),\n FOREIGN KEY(snapshot_key,source_order_id)\n  REFERENCES legacy_woo.order_revision(snapshot_key,source_order_id)\n);\n";

export async function up(db) {
  const { sql } = await import('kysely');
  await sql.raw(LEGACY_HANDOVER_DDL).execute(db);
}

export async function down() {
  throw new Error('Legacy handover queue is a forward-only audit resource');
}
