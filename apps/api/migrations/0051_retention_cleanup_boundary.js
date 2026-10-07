import { sql } from 'kysely';

async function migrationSchema(db) {
  const result = await sql`select current_schema() as schema`.execute(db);
  const schema = result.rows[0]?.schema;
  if (typeof schema !== 'string' || !/^[a-z_][a-z0-9_]*$/.test(schema))
    throw new Error('Approved migration schema required');
  return '"' + schema + '"';
}

export async function up(db) {
  const schema = await migrationSchema(db);
  await sql
    .raw(
      `
CREATE TABLE ${schema}.retention_cleanup_run (
  id uuid PRIMARY KEY,
  kind text NOT NULL CHECK(kind IN (
    'analytics','rum','customer_otp','staff_challenge','staff_preauth',
    'customer_session','staff_session','rate_limit'
  )),
  cutoff timestamptz NOT NULL,
  batch_size integer NOT NULL CHECK(batch_size BETWEEN 1 AND 1000),
  deleted_count integer NOT NULL CHECK(deleted_count BETWEEN 0 AND batch_size),
  executed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX retention_cleanup_run_time
  ON ${schema}.retention_cleanup_run(executed_at DESC,id DESC);

CREATE OR REPLACE FUNCTION ${schema}.retention_cleanup_batch(
  p_kind text,
  p_cutoff timestamptz,
  p_batch_size integer
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, ${schema}
AS $$
DECLARE
  affected integer := 0;
BEGIN
  IF p_cutoff IS NULL OR p_cutoff >= clock_timestamp() THEN
    RAISE EXCEPTION 'Retention cutoff must be in the past';
  END IF;
  IF p_batch_size < 1 OR p_batch_size > 1000 THEN
    RAISE EXCEPTION 'Retention batch size out of range';
  END IF;

  IF p_kind = 'analytics' THEN
    WITH doomed AS (
      SELECT id FROM storefront_analytics_event
      WHERE received_at < p_cutoff
      ORDER BY received_at,id
      LIMIT p_batch_size
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM storefront_analytics_event t USING doomed d WHERE t.id=d.id;
  ELSIF p_kind = 'rum' THEN
    WITH doomed AS (
      SELECT id FROM storefront_rum_sample
      WHERE received_at < p_cutoff
      ORDER BY received_at,id
      LIMIT p_batch_size
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM storefront_rum_sample t USING doomed d WHERE t.id=d.id;
  ELSIF p_kind = 'customer_otp' THEN
    WITH doomed AS (
      SELECT id FROM customer_otp_challenge
      WHERE expires_at < p_cutoff
      ORDER BY expires_at,id
      LIMIT p_batch_size
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM customer_otp_challenge t USING doomed d WHERE t.id=d.id;
  ELSIF p_kind = 'staff_challenge' THEN
    WITH doomed AS (
      SELECT id FROM identity_challenge
      WHERE expires_at < p_cutoff
      ORDER BY expires_at,id
      LIMIT p_batch_size
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM identity_challenge t USING doomed d WHERE t.id=d.id;
  ELSIF p_kind = 'staff_preauth' THEN
    WITH doomed AS (
      SELECT p.id FROM identity_preauth p
      WHERE p.expires_at < p_cutoff
        AND NOT EXISTS (SELECT 1 FROM identity_challenge c WHERE c.preauth_id=p.id)
      ORDER BY p.expires_at,p.id
      LIMIT p_batch_size
      FOR UPDATE OF p SKIP LOCKED
    )
    DELETE FROM identity_preauth t USING doomed d WHERE t.id=d.id;
  ELSIF p_kind = 'customer_session' THEN
    WITH doomed AS (
      SELECT id FROM customer_session
      WHERE least(
        absolute_expires_at,
        idle_expires_at,
        coalesce(revoked_at,'infinity'::timestamptz)
      ) < p_cutoff
      ORDER BY least(
        absolute_expires_at,
        idle_expires_at,
        coalesce(revoked_at,'infinity'::timestamptz)
      ),id
      LIMIT p_batch_size
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM customer_session t USING doomed d WHERE t.id=d.id;
  ELSIF p_kind = 'staff_session' THEN
    WITH doomed AS (
      SELECT id FROM identity_session
      WHERE least(
        absolute_expires_at,
        idle_expires_at,
        coalesce(revoked_at,'infinity'::timestamptz)
      ) < p_cutoff
      ORDER BY least(
        absolute_expires_at,
        idle_expires_at,
        coalesce(revoked_at,'infinity'::timestamptz)
      ),id
      LIMIT p_batch_size
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM identity_session t USING doomed d WHERE t.id=d.id;
  ELSIF p_kind = 'rate_limit' THEN
    WITH doomed AS (
      SELECT scope_code,subject_hash FROM identity_rate_limit
      WHERE window_start < p_cutoff
      ORDER BY window_start,scope_code
      LIMIT p_batch_size
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM identity_rate_limit t USING doomed d
      WHERE t.scope_code=d.scope_code AND t.subject_hash=d.subject_hash;
  ELSE
    RAISE EXCEPTION 'Unsupported retention kind';
  END IF;

  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$;

REVOKE ALL ON FUNCTION ${schema}.retention_cleanup_batch(text,timestamptz,integer) FROM PUBLIC;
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
    .raw(
      `GRANT EXECUTE ON FUNCTION ${schema}.retention_cleanup_batch(text,timestamptz,integer) TO ${runtime}`,
    )
    .execute(db);
  await sql
    .raw(`GRANT SELECT,INSERT ON ${schema}.retention_cleanup_run TO ${runtime}`)
    .execute(db);
  await sql
    .raw(
      `REVOKE UPDATE,DELETE,TRUNCATE ON ${schema}.retention_cleanup_run FROM ${runtime}`,
    )
    .execute(db);
}

export async function down(db) {
  const schema = await migrationSchema(db);
  await sql
    .raw(
      `DROP FUNCTION IF EXISTS ${schema}.retention_cleanup_batch(text,timestamptz,integer);
DROP TABLE IF EXISTS ${schema}.retention_cleanup_run;`,
    )
    .execute(db);
}
