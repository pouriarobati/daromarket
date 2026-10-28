import { sql } from 'kysely';

async function migrationSchema(db) {
  const result = await sql`select current_schema() as schema`.execute(db);
  const schema = result.rows[0]?.schema;
  if (typeof schema !== 'string' || !/^[a-z_][a-z0-9_]*$/.test(schema))
    throw new Error('Approved migration schema required');
  return '"' + schema + '"';
}

export async function up(db) {
  const schema = await migrationSchema(db);
  const owner = (await sql`select current_user as name`.execute(db)).rows[0]?.name;
  const runtime =
    owner === 'daromarket_migrator'
      ? 'daromarket_runtime'
      : owner === 'daromarket_test_migrator'
        ? 'daromarket_test_runtime'
        : null;
  if (!runtime) throw new Error('Approved migration role required');

  // Migration 0091 introduced a mobile banner media hold, but the SECURITY DEFINER
  // release boundary from 0079 did not admit its owner type. Removing a mobile
  // override therefore raised SQLSTATE 22023 and surfaced as HTTP 500.
  await sql
    .raw(
      `
CREATE OR REPLACE FUNCTION ${schema}.release_media_retention_hold(
  p_asset_id uuid, p_owner_type text, p_owner_id uuid
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, ${schema}
AS $$
DECLARE affected integer;
BEGIN
  IF p_asset_id IS NULL OR p_owner_id IS NULL OR p_owner_type IS NULL
    OR p_owner_type NOT IN (
      'merchandising_banner', 'merchandising_banner_mobile',
      'merchandising_landing', 'merchandising_landing_item',
      'product_collection', 'brand_logo', 'category_image',
      'shipping_method'
    ) THEN
    RAISE EXCEPTION 'Unsupported media hold owner' USING ERRCODE='22023';
  END IF;

  DELETE FROM ${schema}.media_retention_hold
    WHERE asset_id=p_asset_id AND owner_type=p_owner_type AND owner_id=p_owner_id;
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$;
REVOKE ALL ON FUNCTION ${schema}.release_media_retention_hold(uuid,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ${schema}.release_media_retention_hold(uuid,text,uuid) TO ${runtime};
`,
    )
    .execute(db);
}

export async function down(_db) {
  // Preserve the security-definer hold-release boundary on rollback.
}
