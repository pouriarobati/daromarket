import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE promotion_campaign (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  campaign_type text NOT NULL CHECK(campaign_type='darotime'),
  name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','retired')),
  effect_type text NOT NULL CHECK(effect_type IN ('percentage','fixed_amount')),
  percentage_bps integer,
  fixed_minor numeric(38,0),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  retired_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES identity_principal,
  updated_by uuid NOT NULL REFERENCES identity_principal,
  CHECK(ends_at>starts_at),
  CHECK(
    (effect_type='percentage' AND percentage_bps BETWEEN 1 AND 9900 AND fixed_minor IS NULL)
    OR
    (effect_type='fixed_amount' AND percentage_bps IS NULL AND fixed_minor>0 AND mod(fixed_minor,10)=0)
  ),
  CHECK((status='retired')=(retired_at IS NOT NULL))
);
CREATE INDEX promotion_campaign_browse
  ON promotion_campaign(status,starts_at DESC,id DESC);
CREATE INDEX promotion_campaign_effective
  ON promotion_campaign(starts_at,ends_at,id)
  WHERE status='active';

CREATE TABLE promotion_campaign_sku (
  promotion_id uuid NOT NULL REFERENCES promotion_campaign ON DELETE CASCADE,
  sku_id uuid NOT NULL REFERENCES sku,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  assigned_by uuid NOT NULL REFERENCES identity_principal,
  PRIMARY KEY(promotion_id,sku_id)
);
CREATE INDEX promotion_campaign_sku_reverse
  ON promotion_campaign_sku(sku_id,promotion_id);

CREATE TABLE promotion_revision (
  id uuid PRIMARY KEY,
  promotion_id uuid NOT NULL REFERENCES promotion_campaign,
  revision_number bigint NOT NULL CHECK(revision_number>0),
  snapshot jsonb NOT NULL CHECK(pg_column_size(snapshot)<=65536),
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
  actor_principal_id uuid NOT NULL REFERENCES identity_principal,
  operation_id uuid NOT NULL,
  request_id uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(promotion_id,revision_number)
);
CREATE INDEX promotion_revision_history
  ON promotion_revision(promotion_id,revision_number DESC);

`,
    )
    .execute(db);
  const result = await sql`select current_user as name`.execute(db);
  const owner = result.rows[0]?.name;
  if (owner !== 'daromarket_migrator' && owner !== 'daromarket_test_migrator')
    throw new Error('Approved migration role required');
  const runtime =
    owner === 'daromarket_migrator' ? 'daromarket_runtime' : 'daromarket_test_runtime';
  await sql
    .raw(`REVOKE UPDATE, DELETE, TRUNCATE ON promotion_revision FROM ${runtime}`)
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS promotion_revision;
DROP TABLE IF EXISTS promotion_campaign_sku;
DROP TABLE IF EXISTS promotion_campaign;
`,
    )
    .execute(db);
}
