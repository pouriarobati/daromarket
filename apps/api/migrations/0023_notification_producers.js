import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE admin_notification
  ADD COLUMN dedupe_key text;
CREATE UNIQUE INDEX admin_notification_dedupe_key_unique
  ON admin_notification(dedupe_key)
  WHERE dedupe_key IS NOT NULL;
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP INDEX IF EXISTS admin_notification_dedupe_key_unique;
ALTER TABLE admin_notification DROP COLUMN IF EXISTS dedupe_key;
`,
    )
    .execute(db);
}
