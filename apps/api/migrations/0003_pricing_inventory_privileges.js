import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE money_unit (
  id uuid PRIMARY KEY, recorded_at timestamptz NOT NULL DEFAULT now(), currency_code char(3) NOT NULL CHECK(currency_code='IRR'),
  unit_code text NOT NULL CHECK(unit_code='rial'), scale smallint NOT NULL CHECK(scale=0), policy_reference text NOT NULL,
  UNIQUE(currency_code,unit_code,scale)
);
CREATE TABLE price_timeline (
  id uuid PRIMARY KEY, sku_id uuid NOT NULL UNIQUE REFERENCES sku, money_unit_id uuid NOT NULL REFERENCES money_unit,
  selected_revision_id uuid, version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES identity_principal, updated_by uuid NOT NULL REFERENCES identity_principal
);
CREATE TABLE price_revision (
  id uuid PRIMARY KEY, recorded_at timestamptz NOT NULL DEFAULT now(), timeline_id uuid NOT NULL REFERENCES price_timeline,
  revision_number bigint NOT NULL CHECK(revision_number>0), reason text NOT NULL,
  finance_policy_version text NOT NULL CHECK(finance_policy_version='consumer-price-v1'),
  actor_principal_id uuid NOT NULL REFERENCES identity_principal, operation_id uuid NOT NULL, request_id uuid NOT NULL,
  UNIQUE(timeline_id,revision_number), UNIQUE(timeline_id,id)
);
ALTER TABLE price_timeline ADD FOREIGN KEY(id,selected_revision_id) REFERENCES price_revision(timeline_id,id) DEFERRABLE INITIALLY DEFERRED;
CREATE TABLE price_period (
  id uuid PRIMARY KEY, recorded_at timestamptz NOT NULL DEFAULT now(), revision_id uuid NOT NULL REFERENCES price_revision,
  valid_from timestamptz NOT NULL, valid_to timestamptz,
  selling_minor numeric(38,0) NOT NULL CHECK(selling_minor>0 AND mod(selling_minor,10)=0),
  comparison_minor numeric(38,0) CHECK(comparison_minor>=selling_minor AND mod(comparison_minor,10)=0),
  input_selling_text text NOT NULL, input_selling_unit text NOT NULL CHECK(input_selling_unit IN ('irr','toman')),
  input_comparison_text text, input_comparison_unit text CHECK(input_comparison_unit IN ('irr','toman')),
  rounding_policy_version text NOT NULL CHECK(rounding_policy_version='consumer-price-v1'),
  CHECK(valid_to>valid_from), CHECK((input_comparison_text IS NULL)=(input_comparison_unit IS NULL)),
  CHECK((comparison_minor IS NULL)=(input_comparison_text IS NULL)), UNIQUE(revision_id,valid_from)
);
CREATE TABLE stock_location (
  id uuid PRIMARY KEY, code text NOT NULL UNIQUE, label text NOT NULL, status text NOT NULL CHECK(status IN ('active','archived')),
  archived_at timestamptz, version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal, created_by_service_code text,
  updated_by uuid REFERENCES identity_principal, updated_by_service_code text,
  CHECK(num_nonnulls(created_by,created_by_service_code)=1), CHECK(num_nonnulls(updated_by,updated_by_service_code)=1),
  CHECK((status='archived')=(archived_at IS NOT NULL))
);
CREATE UNIQUE INDEX stock_location_active ON stock_location(status) WHERE status='active';
CREATE TABLE inventory_account (
  id uuid PRIMARY KEY, sku_id uuid NOT NULL REFERENCES sku, stock_location_id uuid NOT NULL REFERENCES stock_location,
  on_hand bigint NOT NULL, reserved bigint NOT NULL CHECK(reserved>=0 AND on_hand>=reserved),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(sku_id,stock_location_id), UNIQUE(id,sku_id)
);
CREATE INDEX inventory_location ON inventory_account(stock_location_id,sku_id);
CREATE TABLE inventory_movement (
  id uuid PRIMARY KEY, recorded_at timestamptz NOT NULL DEFAULT now(), occurred_at timestamptz NOT NULL DEFAULT now(),
  account_id uuid NOT NULL REFERENCES inventory_account, operation_id uuid NOT NULL, cause_line_id uuid NOT NULL,
  reason_code text NOT NULL CHECK(reason_code IN ('opening','manual_count','correction')), reason text NOT NULL,
  actor_principal_id uuid NOT NULL REFERENCES identity_principal, source_reference text, request_id uuid NOT NULL,
  on_hand_delta bigint NOT NULL, reserved_delta bigint NOT NULL CHECK(reserved_delta=0),
  before_on_hand bigint NOT NULL, before_reserved bigint NOT NULL, after_on_hand bigint NOT NULL, after_reserved bigint NOT NULL,
  CHECK(after_on_hand=before_on_hand+on_hand_delta), CHECK(after_reserved=before_reserved+reserved_delta),
  CHECK(before_on_hand>=before_reserved AND before_reserved>=0 AND after_on_hand>=after_reserved AND after_reserved>=0),
  UNIQUE(account_id,operation_id,cause_line_id)
);
CREATE INDEX inventory_movement_history ON inventory_movement(account_id,recorded_at DESC,id DESC);
  `,
    )
    .execute(db);
  const result = await sql`select current_user as name`.execute(db);
  const owner = result.rows[0]?.name;
  if (owner !== 'daromarket_migrator' && owner !== 'daromarket_test_migrator')
    throw new Error('Approved migration role required');
  const runtime =
    owner === 'daromarket_migrator' ? 'daromarket_runtime' : 'daromarket_test_runtime';
  for (const table of [
    'audit_log',
    'outbox_event',
    'consumer_receipt',
    'product_lifecycle',
    'product_sale_eligibility_history',
    'price_revision',
    'price_period',
    'inventory_movement',
    'media_derivative',
    'media_retention_hold',
    'route_history',
    'money_unit',
    'permission',
  ]) {
    await sql.raw(`REVOKE UPDATE, DELETE, TRUNCATE ON ${table} FROM ${runtime}`).execute(db);
  }
  // Stable identity must not be editable through runtime SQL either.
  await sql.raw(`REVOKE UPDATE ON sku FROM ${runtime}`).execute(db);
  await sql
    .raw(
      `GRANT UPDATE(status,option_signature,barcode,weight_g,length_mm,width_mm,height_mm,archived_at,version,updated_at,updated_by,updated_by_service_code) ON sku TO ${runtime}`,
    )
    .execute(db);
  await sql.raw(`REVOKE UPDATE ON inventory_account FROM ${runtime}`).execute(db);
  await sql
    .raw(`GRANT UPDATE(on_hand,reserved,version,updated_at) ON inventory_account TO ${runtime}`)
    .execute(db);
}
