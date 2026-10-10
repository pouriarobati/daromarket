import { sql } from 'kysely';

export async function up(db) {
  // A deleted customer must not leave an orphaned asynchronous contact-sync job.
  await sql
    .raw(
      `
    ALTER TABLE niksms_contact_sync
      DROP CONSTRAINT niksms_contact_sync_customer_id_fkey,
      ADD CONSTRAINT niksms_contact_sync_customer_id_fkey
        FOREIGN KEY (customer_id) REFERENCES customer_profile(principal_id) ON DELETE CASCADE
  `,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
    ALTER TABLE niksms_contact_sync
      DROP CONSTRAINT niksms_contact_sync_customer_id_fkey,
      ADD CONSTRAINT niksms_contact_sync_customer_id_fkey
        FOREIGN KEY (customer_id) REFERENCES customer_profile(principal_id)
  `,
    )
    .execute(db);
}
