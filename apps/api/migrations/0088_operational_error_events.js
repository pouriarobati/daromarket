import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
    CREATE TABLE operational_error_event (
      id uuid PRIMARY KEY,
      source text NOT NULL CHECK (source IN ('api','storefront','admin')),
      category text NOT NULL CHECK (category IN ('server','request','javascript','promise','render')),
      code text COLLATE "C" NOT NULL CHECK (length(code) BETWEEN 1 AND 64 AND code ~ '^[A-Za-z][A-Za-z0-9_.-]*$'),
      route_class text NOT NULL CHECK (route_class IN ('home','category','brand','product','search','collection','cart','checkout','shipping','payment','account','login','content','admin','other')),
      device_class text CHECK (device_class IN ('mobile','tablet','desktop')),
      release text COLLATE "C" NOT NULL CHECK (length(release) BETWEEN 1 AND 64 AND release ~ '^[A-Za-z0-9._-]+$'),
      fingerprint char(64) COLLATE "C" NOT NULL CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
      request_id text COLLATE "C" CHECK (request_id ~ '^[A-Za-z0-9_.:-]{1,64}$'),
      trace_id text COLLATE "C" CHECK (trace_id ~ '^[a-f0-9]{32}$'),
      http_status integer CHECK (http_status BETWEEN 400 AND 599),
      received_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX operational_error_event_time ON operational_error_event(received_at DESC,id DESC);
    CREATE INDEX operational_error_event_group ON operational_error_event(fingerprint,received_at DESC);
    CREATE INDEX operational_error_event_source_time ON operational_error_event(source,received_at DESC);
  `,
    )
    .execute(db);
  await sql
    .raw(
      `
    ALTER TABLE retention_cleanup_run
      DROP CONSTRAINT retention_cleanup_run_kind_check,
      ADD CONSTRAINT retention_cleanup_run_kind_check CHECK(kind IN (
        'analytics','rum','errors','customer_otp','staff_challenge','staff_preauth',
        'customer_session','staff_session','rate_limit'
      ));
  `,
    )
    .execute(db);
  const owner = (await sql`select current_user as name`.execute(db)).rows[0]?.name;
  const runtime =
    owner === 'daromarket_migrator'
      ? 'daromarket_runtime'
      : owner === 'daromarket_test_migrator'
        ? 'daromarket_test_runtime'
        : null;
  if (!runtime) throw new Error('Approved migration role required');
  await sql.raw('GRANT SELECT,INSERT,DELETE ON operational_error_event TO ' + runtime).execute(db);
}
export async function down(db) {
  await sql
    .raw(
      `
    DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM retention_cleanup_run WHERE kind='errors') THEN
        RAISE EXCEPTION 'Remove error retention audit records before rolling back migration 0087';
      END IF;
    END $$;
    ALTER TABLE retention_cleanup_run
      DROP CONSTRAINT retention_cleanup_run_kind_check,
      ADD CONSTRAINT retention_cleanup_run_kind_check CHECK(kind IN (
        'analytics','rum','customer_otp','staff_challenge','staff_preauth',
        'customer_session','staff_session','rate_limit'
      ));
    DROP TABLE IF EXISTS operational_error_event;
  `,
    )
    .execute(db);
}
