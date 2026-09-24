import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE home_template_publication_schedule (
  id uuid PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  template_id uuid NOT NULL REFERENCES home_template ON DELETE CASCADE,
  revision_id uuid NOT NULL,
  template_version bigint NOT NULL CHECK(template_version>0),
  publish_at timestamptz NOT NULL,
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 1000),
  status text NOT NULL DEFAULT 'scheduled'
    CHECK(status IN ('scheduled','completed','cancelled','failed')),
  requested_by uuid NOT NULL REFERENCES identity_principal,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  cancelled_at timestamptz,
  failure_code text CHECK(failure_code IS NULL OR failure_code ~ '^[a-z][a-z0-9_.]{0,63}$'),
  CONSTRAINT home_template_publication_revision_fk
    FOREIGN KEY(revision_id,template_id)
    REFERENCES home_template_revision(id,template_id),
  CHECK(
    (status='scheduled' AND completed_at IS NULL AND cancelled_at IS NULL AND failure_code IS NULL)
    OR (status='completed' AND completed_at IS NOT NULL AND cancelled_at IS NULL AND failure_code IS NULL)
    OR (status='cancelled' AND completed_at IS NULL AND cancelled_at IS NOT NULL AND failure_code IS NULL)
    OR (status='failed' AND completed_at IS NOT NULL AND cancelled_at IS NULL AND failure_code IS NOT NULL)
  )
);
CREATE UNIQUE INDEX home_template_one_scheduled_publication
  ON home_template_publication_schedule(template_id)
  WHERE status='scheduled';
CREATE INDEX home_template_publication_due
  ON home_template_publication_schedule(publish_at,id)
  WHERE status='scheduled';
CREATE INDEX home_template_revision_history
  ON home_template_revision(template_id,revision_number DESC);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP INDEX IF EXISTS home_template_revision_history;
DROP TABLE IF EXISTS home_template_publication_schedule;
`,
    )
    .execute(db);
}
