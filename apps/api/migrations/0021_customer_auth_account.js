import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE UNIQUE INDEX customer_profile_phone_unique
  ON customer_profile(phone) WHERE phone IS NOT NULL;

CREATE TABLE customer_mobile_identity (
  principal_id uuid PRIMARY KEY REFERENCES customer_profile(principal_id) ON DELETE CASCADE,
  normalized_mobile text NOT NULL UNIQUE CHECK(normalized_mobile ~ '^09[0-9]{9}$'),
  mobile_hash bytea NOT NULL UNIQUE,
  verified_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE customer_otp_challenge (
  id uuid PRIMARY KEY,
  normalized_mobile text NOT NULL CHECK(normalized_mobile ~ '^09[0-9]{9}$'),
  mobile_hash bytea NOT NULL,
  code_hash bytea NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_otp_mobile_created ON customer_otp_challenge(mobile_hash,created_at DESC);
CREATE INDEX customer_otp_expiry ON customer_otp_challenge(expires_at) WHERE consumed_at IS NULL;

CREATE TABLE customer_session (
  id uuid PRIMARY KEY,
  principal_id uuid NOT NULL REFERENCES customer_profile(principal_id) ON DELETE CASCADE,
  token_hash bytea NOT NULL UNIQUE,
  issued_at timestamptz NOT NULL DEFAULT now(),
  absolute_expires_at timestamptz NOT NULL,
  idle_expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(absolute_expires_at>issued_at AND idle_expires_at>issued_at AND idle_expires_at<=absolute_expires_at)
);
CREATE INDEX customer_session_principal ON customer_session(principal_id,revoked_at);
CREATE INDEX customer_session_expiry ON customer_session(idle_expires_at) WHERE revoked_at IS NULL;

CREATE TABLE customer_address (
  id uuid PRIMARY KEY,
  customer_id uuid NOT NULL REFERENCES customer_profile(principal_id) ON DELETE CASCADE,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  label text CHECK(label IS NULL OR length(label)<=100),
  recipient_name text NOT NULL CHECK(length(btrim(recipient_name)) BETWEEN 1 AND 200),
  recipient_phone text NOT NULL CHECK(recipient_phone ~ '^09[0-9]{9}$'),
  province text NOT NULL CHECK(length(btrim(province)) BETWEEN 1 AND 120),
  city text NOT NULL CHECK(length(btrim(city)) BETWEEN 1 AND 120),
  address_line1 text NOT NULL CHECK(length(btrim(address_line1)) BETWEEN 1 AND 500),
  address_line2 text CHECK(address_line2 IS NULL OR length(address_line2)<=500),
  postal_code text CHECK(postal_code IS NULL OR length(postal_code)<=32),
  is_default boolean NOT NULL DEFAULT false,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_address_customer ON customer_address(customer_id,archived_at,created_at DESC);
CREATE UNIQUE INDEX customer_address_one_default
  ON customer_address(customer_id) WHERE is_default AND archived_at IS NULL;

ALTER TABLE checkout_attempt DROP CONSTRAINT IF EXISTS checkout_attempt_check;
ALTER TABLE checkout_attempt ADD CONSTRAINT checkout_attempt_identity_check
  CHECK(customer_id IS NOT NULL OR guest_phone IS NOT NULL);
`,
    )
    .execute(db);
}
export async function down(db) {
  await sql
    .raw(
      `
ALTER TABLE checkout_attempt DROP CONSTRAINT IF EXISTS checkout_attempt_identity_check;
ALTER TABLE checkout_attempt ADD CONSTRAINT checkout_attempt_check
  CHECK((customer_id IS NULL)=(guest_phone IS NOT NULL));
DROP TABLE IF EXISTS customer_address;
DROP TABLE IF EXISTS customer_session;
DROP TABLE IF EXISTS customer_otp_challenge;
DROP TABLE IF EXISTS customer_mobile_identity;
DROP INDEX IF EXISTS customer_profile_phone_unique;
`,
    )
    .execute(db);
}
