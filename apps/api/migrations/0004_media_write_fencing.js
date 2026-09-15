import { sql } from 'kysely';
export async function up(db) {
  await sql
    .raw(
      `
ALTER TABLE media_upload_intent ADD COLUMN write_lease_token uuid, ADD COLUMN write_leased_until timestamptz,
  ADD CONSTRAINT media_upload_write_lease CHECK ((write_lease_token IS NULL)=(write_leased_until IS NULL));
CREATE INDEX media_upload_expiry ON media_upload_intent(expires_at,asset_id) WHERE finalized_at IS NULL;
CREATE TABLE media_staged_object (
  object_key text PRIMARY KEY, asset_id uuid NOT NULL REFERENCES media_asset, source_version text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX media_staged_asset ON media_staged_object(asset_id);
`,
    )
    .execute(db);
}
