import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE shipping_provider_service (
  provider_code text NOT NULL CHECK(provider_code ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  service_code text NOT NULL CHECK(service_code ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  display_name text NOT NULL CHECK(length(btrim(display_name)) BETWEEN 1 AND 200),
  description text,
  status text NOT NULL DEFAULT 'inactive' CHECK(status IN ('active','inactive')),
  sort_order integer NOT NULL DEFAULT 0 CHECK(sort_order BETWEEN 0 AND 10000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(provider_code,service_code),
  CHECK(description IS NULL OR length(btrim(description)) BETWEEN 1 AND 1000)
);

INSERT INTO shipping_provider_service(
  provider_code,service_code,display_name,description,status,sort_order
) VALUES
  ('tapin','post','پست از طریق تاپین','استعلام آنلاین هزینه، ثبت مرسوله و رهگیری پست از طریق Tapin.','active',10),
  ('tapin','tipax','تیپاکس از طریق تاپین','سرویس تیپاکس از طریق Tapin؛ فعال‌سازی آن مستقل از سرویس پست مدیریت می‌شود.','inactive',20);

CREATE INDEX shipping_provider_service_active_sort
  ON shipping_provider_service(provider_code,status,sort_order,service_code);
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DROP INDEX IF EXISTS shipping_provider_service_active_sort;
DROP TABLE IF EXISTS shipping_provider_service;
`,
    )
    .execute(db);
}
