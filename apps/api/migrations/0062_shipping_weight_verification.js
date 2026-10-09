import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE shipping_weight_verification (
  id uuid PRIMARY KEY,
  sku_id uuid NOT NULL REFERENCES sku(id),
  previous_weight_g numeric(18,6),
  verified_weight_g numeric(18,6) NOT NULL CHECK(verified_weight_g > 0),
  evidence_source text NOT NULL CHECK(length(btrim(evidence_source)) BETWEEN 8 AND 500),
  batch_id uuid NOT NULL,
  verified_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(batch_id,sku_id)
);
CREATE INDEX shipping_weight_verification_sku
 ON shipping_weight_verification(sku_id,verified_at DESC);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql.raw('DROP TABLE shipping_weight_verification').execute(db);
}
