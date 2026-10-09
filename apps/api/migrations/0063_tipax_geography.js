import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE tipax_geo_city_map (
  city_id bigint PRIMARY KEY REFERENCES geo_city(id),
  provider_province_pk integer NOT NULL CHECK(provider_province_pk>0),
  provider_city_pk integer NOT NULL UNIQUE CHECK(provider_city_pk>0),
  synced_at timestamptz NOT NULL DEFAULT now()
);
`,
    )
    .execute(db);
}
export async function down(db) {
  await sql.raw('DROP TABLE tipax_geo_city_map').execute(db);
}
