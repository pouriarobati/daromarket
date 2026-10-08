import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE tapin_geo_province_map (
  province_id bigint PRIMARY KEY REFERENCES geo_province(id),
  tapin_province_code integer NOT NULL UNIQUE,
  synced_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE tapin_geo_city_map (
  city_id bigint PRIMARY KEY REFERENCES geo_city(id),
  province_id bigint NOT NULL,
  tapin_city_code integer NOT NULL,
  synced_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(city_id,province_id) REFERENCES geo_city(id,province_id),
  UNIQUE(province_id,tapin_city_code)
);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw('DROP TABLE IF EXISTS tapin_geo_city_map; DROP TABLE IF EXISTS tapin_geo_province_map;')
    .execute(db);
}
