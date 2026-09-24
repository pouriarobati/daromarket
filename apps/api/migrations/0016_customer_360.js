import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE customer_profile (
  principal_id uuid PRIMARY KEY,
  principal_realm text NOT NULL DEFAULT 'customer' CHECK(principal_realm='customer'),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  display_name text CHECK(display_name IS NULL OR length(display_name) <= 300),
  phone text CHECK(phone IS NULL OR length(phone) <= 64),
  email text CHECK(email IS NULL OR length(email) <= 320),
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','blocked')),
  marketing_consent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(principal_id,principal_realm) REFERENCES identity_principal(id,realm) ON DELETE CASCADE
);
CREATE INDEX customer_profile_created_idx ON customer_profile(created_at DESC,principal_id DESC);
CREATE INDEX customer_profile_status_idx ON customer_profile(status,created_at DESC);

CREATE TABLE customer_note (
  id uuid PRIMARY KEY,
  customer_id uuid NOT NULL REFERENCES customer_profile(principal_id) ON DELETE CASCADE,
  body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 4000),
  actor_principal_id uuid REFERENCES identity_principal,
  actor_service_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK((actor_principal_id IS NOT NULL) <> (actor_service_code IS NOT NULL))
);
CREATE INDEX customer_note_customer_idx ON customer_note(customer_id,created_at DESC,id DESC);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP TABLE IF EXISTS customer_note;
DROP TABLE IF EXISTS customer_profile;
`,
    )
    .execute(db);
}
