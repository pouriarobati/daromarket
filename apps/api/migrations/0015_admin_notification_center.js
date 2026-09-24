import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE admin_notification (
  id uuid PRIMARY KEY,
  severity text NOT NULL CHECK(severity IN ('info','success','warning','error')),
  title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 300),
  body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 4000),
  recipient_principal_id uuid REFERENCES identity_principal,
  audience_capability text,
  resource_type text CHECK(resource_type IS NULL OR resource_type ~ '^[A-Za-z][A-Za-z0-9_.-]{0,63}$'),
  resource_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  CHECK(expires_at IS NULL OR expires_at > created_at),
  CHECK((resource_type IS NULL) = (resource_id IS NULL))
);
CREATE INDEX admin_notification_created_idx ON admin_notification(created_at DESC,id DESC);
CREATE INDEX admin_notification_recipient_idx
  ON admin_notification(recipient_principal_id,created_at DESC)
  WHERE recipient_principal_id IS NOT NULL;
CREATE INDEX admin_notification_capability_idx
  ON admin_notification(audience_capability,created_at DESC)
  WHERE audience_capability IS NOT NULL;

CREATE TABLE admin_notification_receipt (
  notification_id uuid NOT NULL REFERENCES admin_notification ON DELETE CASCADE,
  principal_id uuid NOT NULL REFERENCES identity_principal ON DELETE CASCADE,
  read_at timestamptz,
  dismissed_at timestamptz,
  PRIMARY KEY(notification_id,principal_id),
  CHECK(dismissed_at IS NULL OR read_at IS NOT NULL)
);
CREATE INDEX admin_notification_receipt_principal_idx
  ON admin_notification_receipt(principal_id,read_at,dismissed_at);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS admin_notification_receipt;
DROP TABLE IF EXISTS admin_notification;
`,
    )
    .execute(db);
}
