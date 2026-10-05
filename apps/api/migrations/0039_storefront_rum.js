import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE storefront_rum_sample (
  id uuid PRIMARY KEY,
  session_id uuid NOT NULL,
  metric text NOT NULL CHECK(metric IN (
    'lcp','inp','cls','nav_ttfb','nav_dom_interactive','nav_load_complete'
  )),
  value numeric(18,4) NOT NULL CHECK(
    value>=0 AND (
      (metric='cls' AND value<=100)
      OR
      (metric<>'cls' AND value<=600000)
    )
  ),
  rating text CHECK(rating IN ('good','needs_improvement','poor')),
  route_class text NOT NULL CHECK(route_class IN (
    'home','category','brand','product','search','collection','cart','checkout',
    'account','login','content','other'
  )),
  device_class text NOT NULL CHECK(device_class IN ('mobile','tablet','desktop')),
  navigation_type text NOT NULL CHECK(navigation_type IN (
    'navigate','reload','back_forward','prerender','restore','unknown'
  )),
  release text COLLATE "C" NOT NULL
    CHECK(length(release) BETWEEN 1 AND 64 AND release ~ '^[A-Za-z0-9._-]+$'),
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  CHECK(
    (metric IN ('lcp','inp','cls') AND rating IS NOT NULL)
    OR
    (metric NOT IN ('lcp','inp','cls') AND rating IS NULL)
  )
);

CREATE INDEX storefront_rum_metric_time
  ON storefront_rum_sample(metric,occurred_at DESC,id DESC);
CREATE INDEX storefront_rum_release_time
  ON storefront_rum_sample(release,occurred_at DESC,id DESC);
CREATE INDEX storefront_rum_breakdown
  ON storefront_rum_sample(route_class,device_class,release,occurred_at DESC);
`,
    )
    .execute(db);

  const current = await sql`select current_user as name`.execute(db);
  const owner = current.rows[0]?.name;
  const runtime =
    owner === 'daromarket_migrator'
      ? 'daromarket_runtime'
      : owner === 'daromarket_test_migrator'
        ? 'daromarket_test_runtime'
        : null;
  if (!runtime) throw new Error('Approved migration role required');
  await sql.raw(`GRANT SELECT,INSERT,DELETE ON storefront_rum_sample TO ${runtime}`).execute(db);
}

export async function down(db) {
  await sql.raw('DROP TABLE IF EXISTS storefront_rum_sample;').execute(db);
}
