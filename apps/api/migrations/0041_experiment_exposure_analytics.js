import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE feature_flag_experiment_contract (
  id uuid PRIMARY KEY,
  flag_id uuid NOT NULL REFERENCES feature_flag,
  flag_version bigint NOT NULL CHECK(flag_version>0),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  status text NOT NULL DEFAULT 'draft'
    CHECK(status IN ('draft','active','closed')),
  hypothesis text NOT NULL CHECK(length(btrim(hypothesis)) BETWEEN 1 AND 1000),
  primary_outcome text NOT NULL CHECK(primary_outcome IN (
    'add_to_cart','checkout_start','order_created','paid'
  )),
  attribution_hours integer NOT NULL CHECK(attribution_hours BETWEEN 1 AND 720),
  activated_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal,
  created_by_service_code text,
  updated_by uuid REFERENCES identity_principal,
  updated_by_service_code text,
  CHECK(num_nonnulls(created_by,created_by_service_code)=1),
  CHECK(num_nonnulls(updated_by,updated_by_service_code)=1),
  CHECK(
    (status='draft' AND activated_at IS NULL AND closed_at IS NULL)
    OR (status='active' AND activated_at IS NOT NULL AND closed_at IS NULL)
    OR (status='closed' AND activated_at IS NOT NULL AND closed_at IS NOT NULL)
  ),
  UNIQUE(flag_id,flag_version)
);

CREATE INDEX feature_flag_experiment_status
  ON feature_flag_experiment_contract(status,activated_at DESC,id DESC);

CREATE INDEX feature_flag_experiment_flag
  ON feature_flag_experiment_contract(flag_id,flag_version DESC);
`,
    )
    .execute(db);

  const current = await sql`select current_user as name`.execute(db);
  const owner = current.rows[0]?.name;
  const runtime =
    owner === 'daromarket_migrator'
      ? 'daromarket_runtime'
      : owner === 'daromarket_test_migrator'
        ? 'daromarket_test_runtime'
        : null;
  if (!runtime) throw new Error('Approved migration role required');
  await sql
    .raw(`GRANT SELECT,INSERT,UPDATE ON feature_flag_experiment_contract TO ${runtime}`)
    .execute(db);
}

export async function down(db) {
  await sql.raw('DROP TABLE IF EXISTS feature_flag_experiment_contract;').execute(db);
}
