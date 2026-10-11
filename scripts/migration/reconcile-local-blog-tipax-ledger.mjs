// Reconcile a local development database that imported WordPress legacy archive
// before the Tipax parcel-dimensions migration was allocated 0072.
// Intentionally never usable against staging or production.
import pg from '../../apps/api/node_modules/pg/lib/index.js';

const oldBlog = '0072_wordpress_blog_legacy.js';
const newBlog = '0073_wordpress_blog_legacy.js';
const tipax = '0072_tipax_parcel_dimensions.js';
const apply = process.argv.includes('--apply');
const test = process.argv.includes('--test');
const urlText = test ? process.env.DARO_TEST_MIGRATION_DB_URL : process.env.DARO_MIGRATION_DB_URL;
if (!urlText) throw new Error('Local migration database URL is required');
const url = new URL(urlText);
if (
  !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
  url.pathname !== (test ? '/daromarket_test' : '/daromarket') ||
  (process.env.DARO_ENV &&
    !['development', ...(test ? ['test'] : [])].includes(process.env.DARO_ENV))
)
  throw new Error('Refusing migration-ledger reconciliation outside local development database');

const client = new pg.Client({ connectionString: urlText });
await client.connect();
try {
  await client.query('BEGIN');
  // Prevent concurrent schema/migration changes while checking the ledger.
  await client.query('LOCK TABLE kysely_migration IN SHARE ROW EXCLUSIVE MODE');
  const migrations = (
    await client.query(
      "SELECT name,timestamp FROM kysely_migration WHERE name LIKE '007%' ORDER BY timestamp",
    )
  ).rows;
  const existing = new Map(migrations.map((row) => [row.name, row.timestamp]));
  if (
    !existing.has(oldBlog) ||
    existing.has(newBlog) ||
    existing.has(tipax) ||
    migrations.some((row) => row.name > oldBlog && row.name !== oldBlog)
  )
    throw new Error('Migration ledger is not the explicitly supported old local state');
  const table = (
    await client.query(
      "SELECT to_regclass('public.content_article_wordpress_legacy') IS NOT NULL AS present",
    )
  ).rows[0];
  if (!table?.present) throw new Error('Imported WordPress legacy archive table is missing');
  const blogColumns = (
    await client.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='content_article_wordpress_legacy'",
    )
  ).rows.map((r) => r.column_name);
  const required = [
    'wordpress_id',
    'article_id',
    'legacy_url',
    'wordpress_content_html',
    'public_content_html',
    'wordpress_seo',
    'wordpress_payload',
    'source_sha256',
  ];
  if (required.some((column) => !blogColumns.includes(column)))
    throw new Error('Legacy WordPress table structure does not match the expected migration');
  const archived = (
    await client.query('SELECT count(*)::integer AS count FROM content_article_wordpress_legacy')
  ).rows[0]?.count;
  if (!Number.isInteger(archived) || (!test && archived < 358) || archived < 0)
    throw new Error(
      'Existing WordPress archive is incomplete; refusing to alter migration history',
    );
  const tipaxTable = (
    await client.query(
      "SELECT to_regclass('public.shipping_method_tipax_config') IS NOT NULL AS present",
    )
  ).rows[0];
  if (!tipaxTable?.present) throw new Error('Tipax method configuration table is missing');
  const tipaxColumns = (
    await client.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='shipping_method_tipax_config' AND column_name IN ('length_cm','width_cm','height_cm')",
    )
  ).rows;
  if (tipaxColumns.length)
    throw new Error('Tipax parcel dimension schema is already partially or fully migrated');
  const original = existing.get(oldBlog);
  if (!Number.isFinite(Date.parse(original)))
    throw new Error('Existing migration timestamp cannot be verified');
  const replacement = new Date(Date.parse(original) + 1000).toISOString();
  console.log(
    JSON.stringify({
      mode: apply ? (test ? 'apply-local-test' : 'apply-local-development') : 'dry-run',
      supported: true,
      oldBlog,
      newBlog,
      tipax,
      originalBlogTimestamp: original,
      newBlogTimestamp: replacement,
      archivedArticles: archived,
      action: 'apply checked Tipax dimension columns and reconcile local Kysely ledger',
    }),
  );
  if (apply) {
    // Exact equivalent of the production migration 0072_tipax_parcel_dimensions.js.
    await client.query(
      'ALTER TABLE shipping_method_tipax_config ' +
        'ADD COLUMN length_cm integer CHECK(length_cm BETWEEN 5 AND 200), ' +
        'ADD COLUMN width_cm integer CHECK(width_cm BETWEEN 5 AND 200), ' +
        'ADD COLUMN height_cm integer CHECK(height_cm BETWEEN 5 AND 200)',
    );
    await client.query('UPDATE kysely_migration SET name=$1,timestamp=$2 WHERE name=$3', [
      newBlog,
      replacement,
      oldBlog,
    ]);
    await client.query('INSERT INTO kysely_migration(name,timestamp) VALUES($1,$2)', [
      tipax,
      original,
    ]);
    await client.query('COMMIT');
    console.log('LOCAL_RECONCILIATION_APPLIED');
  } else {
    await client.query('ROLLBACK');
  }
} catch (failure) {
  await client.query('ROLLBACK').catch(() => undefined);
  throw failure;
} finally {
  await client.end();
}
