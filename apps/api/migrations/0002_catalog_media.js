import { sql } from 'kysely';

export async function up(db) {
  const root = `id uuid PRIMARY KEY, version bigint NOT NULL DEFAULT 1 CHECK(version>0),
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()`;
  const actor = `created_by uuid REFERENCES identity_principal, created_by_service_code text,
    updated_by uuid REFERENCES identity_principal, updated_by_service_code text,
    CHECK(num_nonnulls(created_by,created_by_service_code)=1), CHECK(num_nonnulls(updated_by,updated_by_service_code)=1)`;
  await sql
    .raw(
      `
CREATE TABLE media_asset (${root}, ${actor},
  state text NOT NULL CHECK(state IN ('upload_pending','quarantined','processing','ready','failed','retiring','deleted')),
  source_key text NOT NULL UNIQUE, source_version text, source_sha256 bytea,
  mime_type text, size_bytes bigint CHECK(size_bytes>0 AND size_bytes<=10485760),
  width_px integer CHECK(width_px>0 AND width_px<=10000), height_px integer CHECK(height_px>0 AND height_px<=10000),
  manifest_version bigint CHECK(manifest_version>0), failure_code text, retire_claim uuid,
  CHECK(state<>'ready' OR (source_sha256 IS NOT NULL AND source_version IS NOT NULL AND manifest_version IS NOT NULL AND width_px IS NOT NULL AND height_px IS NOT NULL)),
  CHECK(state NOT IN ('retiring','deleted') OR retire_claim IS NOT NULL)
);
CREATE TABLE media_upload_intent (${root},
  asset_id uuid NOT NULL UNIQUE REFERENCES media_asset, owner_principal_id uuid NOT NULL REFERENCES identity_principal,
  expected_size bigint NOT NULL CHECK(expected_size BETWEEN 1 AND 10485760),
  expected_type text NOT NULL CHECK(expected_type IN ('image/jpeg','image/png','image/webp')),
  expires_at timestamptz NOT NULL, finalized_at timestamptz
);
CREATE TABLE media_derivative (
  id uuid PRIMARY KEY, recorded_at timestamptz NOT NULL DEFAULT now(), asset_id uuid NOT NULL REFERENCES media_asset,
  manifest_version bigint NOT NULL CHECK(manifest_version>0), profile_code text NOT NULL,
  object_key text NOT NULL UNIQUE, object_version text NOT NULL, sha256 bytea NOT NULL,
  width_px integer NOT NULL CHECK(width_px>0), height_px integer NOT NULL CHECK(height_px>0),
  size_bytes bigint NOT NULL CHECK(size_bytes>0), mime_type text NOT NULL CHECK(mime_type IN ('image/webp','image/png','image/jpeg')),
  UNIQUE(asset_id,manifest_version,profile_code)
);
CREATE TABLE media_processing_attempt (${root},
  asset_id uuid NOT NULL REFERENCES media_asset, source_version text NOT NULL, profile_version text NOT NULL,
  lease_token uuid, leased_until timestamptz, state text NOT NULL CHECK(state IN ('pending','leased','succeeded','failed','dead_letter')),
  attempts integer NOT NULL CHECK(attempts>=0), next_attempt_at timestamptz, safe_error_code text,
  UNIQUE(asset_id,source_version,profile_version), CHECK((lease_token IS NULL)=(leased_until IS NULL))
);
CREATE TABLE media_cleanup_intent (${root},
  asset_id uuid NOT NULL REFERENCES media_asset, retirement_claim uuid NOT NULL, manifest_version bigint,
  state text NOT NULL CHECK(state IN ('pending','processing','complete','dead_letter')),
  attempts integer NOT NULL DEFAULT 0, next_attempt_at timestamptz, confirmed_absent_at timestamptz,
  UNIQUE(asset_id,retirement_claim)
);
CREATE TABLE media_retention_hold (
  id uuid PRIMARY KEY, recorded_at timestamptz NOT NULL DEFAULT now(), asset_id uuid NOT NULL REFERENCES media_asset,
  owner_type text NOT NULL, owner_id uuid NOT NULL, retain_until timestamptz, reason_code text NOT NULL,
  UNIQUE(asset_id,owner_type,owner_id)
);
CREATE TABLE brand (${root}, ${actor},
  name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 300), description text,
  status text NOT NULL CHECK(status IN ('active','archived')), media_asset_id uuid REFERENCES media_asset,
  archived_at timestamptz, CHECK((status='archived')=(archived_at IS NOT NULL))
);
CREATE INDEX brand_browse ON brand(status,name,id);
CREATE TABLE taxonomy_structure (${root}, scope_code text NOT NULL UNIQUE);
CREATE TABLE category (${root}, ${actor},
  parent_id uuid REFERENCES category, name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 300),
  description text, position integer NOT NULL CHECK(position>=0),
  status text NOT NULL CHECK(status IN ('draft','active','archived')), media_asset_id uuid REFERENCES media_asset,
  archived_at timestamptz, CHECK(parent_id<>id), CHECK((status='archived')=(archived_at IS NOT NULL)),
  UNIQUE NULLS NOT DISTINCT(parent_id,position) DEFERRABLE INITIALLY DEFERRED
);
CREATE TABLE product (${root}, ${actor},
  title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 300), short_description text,
  body_document jsonb, body_schema_version integer, brand_id uuid REFERENCES brand,
  status text NOT NULL CHECK(status IN ('draft','published','unpublished','archived')),
  sale_eligibility_status text NOT NULL DEFAULT 'pending_review' CHECK(sale_eligibility_status IN ('pending_review','approved','restricted','rejected')),
  primary_category_id uuid, archived_at timestamptz,
  CHECK((body_document IS NULL)=(body_schema_version IS NULL)),
  CHECK(body_schema_version=1), CHECK((status='archived')=(archived_at IS NOT NULL))
);
CREATE INDEX product_list ON product(status,updated_at DESC,id DESC);
CREATE INDEX product_brand ON product(brand_id,id);
CREATE TABLE product_category (
  product_id uuid NOT NULL REFERENCES product, category_id uuid NOT NULL REFERENCES category,
  assigned_at timestamptz NOT NULL DEFAULT now(), assigned_by uuid NOT NULL REFERENCES identity_principal,
  PRIMARY KEY(product_id,category_id)
);
CREATE INDEX product_category_reverse ON product_category(category_id,product_id);
ALTER TABLE product ADD FOREIGN KEY(id,primary_category_id) REFERENCES product_category(product_id,category_id) DEFERRABLE INITIALLY DEFERRED;
CREATE TABLE product_lifecycle (
  id uuid PRIMARY KEY, recorded_at timestamptz NOT NULL DEFAULT now(), product_id uuid NOT NULL REFERENCES product,
  from_state text, to_state text NOT NULL CHECK(to_state IN ('draft','published','unpublished','archived')),
  product_version bigint NOT NULL CHECK(product_version>0), policy_version text, reason text NOT NULL,
  actor_principal_id uuid REFERENCES identity_principal, actor_service_code text,
  operation_id uuid NOT NULL, request_id uuid NOT NULL, UNIQUE(product_id,product_version),
  CHECK(num_nonnulls(actor_principal_id,actor_service_code)=1), CHECK(to_state<>'published' OR policy_version='product-publish-v1')
);
CREATE TABLE product_sale_eligibility_history (
  id uuid PRIMARY KEY, recorded_at timestamptz NOT NULL DEFAULT now(), product_id uuid NOT NULL REFERENCES product,
  product_version bigint NOT NULL CHECK(product_version>0), previous_status text,
  next_status text NOT NULL CHECK(next_status IN ('pending_review','approved','restricted','rejected')),
  policy_reference text NOT NULL, reason text NOT NULL,
  actor_principal_id uuid REFERENCES identity_principal, actor_service_code text,
  operation_id uuid NOT NULL, request_id uuid NOT NULL, UNIQUE(product_id,product_version),
  CHECK(num_nonnulls(actor_principal_id,actor_service_code)=1)
);
CREATE TABLE attribute_definition (${root}, ${actor},
  code text NOT NULL UNIQUE, label text NOT NULL, kind text NOT NULL CHECK(kind IN ('text','number','boolean','select')),
  scope text NOT NULL CHECK(scope IN ('product','sku','both')), unit_code text, filterable boolean NOT NULL,
  position integer NOT NULL CHECK(position>=0), status text NOT NULL CHECK(status IN ('active','retired'))
);
CREATE TABLE attribute_value (${root}, ${actor},
  definition_id uuid NOT NULL REFERENCES attribute_definition, code text NOT NULL, label text NOT NULL,
  position integer NOT NULL CHECK(position>=0), status text NOT NULL CHECK(status IN ('active','retired')),
  UNIQUE(definition_id,code), UNIQUE(id,definition_id)
);
CREATE TABLE product_variant_axis (
  product_id uuid NOT NULL REFERENCES product, definition_id uuid NOT NULL REFERENCES attribute_definition,
  position integer NOT NULL CHECK(position>=0), PRIMARY KEY(product_id,definition_id), UNIQUE(product_id,position)
);
CREATE TABLE sku (${root}, ${actor},
  product_id uuid NOT NULL REFERENCES product, option_signature text NOT NULL,
  code text COLLATE "C" NOT NULL CHECK(length(btrim(code)) BETWEEN 1 AND 100 AND code=btrim(code) AND code=normalize(code,NFC)),
  barcode text COLLATE "C", status text NOT NULL CHECK(status IN ('enabled','disabled','archived')),
  weight_g numeric(18,6) CHECK(weight_g>0), length_mm numeric(18,6) CHECK(length_mm>0),
  width_mm numeric(18,6) CHECK(width_mm>0), height_mm numeric(18,6) CHECK(height_mm>0), archived_at timestamptz,
  UNIQUE(code), UNIQUE(product_id,option_signature), UNIQUE(id,product_id), CHECK((status='archived')=(archived_at IS NOT NULL))
);
CREATE INDEX sku_product ON sku(product_id,status,id);
CREATE TABLE sku_option (
  sku_id uuid NOT NULL, product_id uuid NOT NULL, definition_id uuid NOT NULL, value_id uuid NOT NULL,
  PRIMARY KEY(sku_id,definition_id), FOREIGN KEY(sku_id,product_id) REFERENCES sku(id,product_id),
  FOREIGN KEY(product_id,definition_id) REFERENCES product_variant_axis(product_id,definition_id),
  FOREIGN KEY(value_id,definition_id) REFERENCES attribute_value(id,definition_id)
);
CREATE TABLE product_media (${root},
  product_id uuid NOT NULL REFERENCES product, media_asset_id uuid NOT NULL REFERENCES media_asset,
  position integer NOT NULL CHECK(position>=0), is_primary boolean NOT NULL, alt_text text NOT NULL,
  attached_by uuid NOT NULL REFERENCES identity_principal, UNIQUE(product_id,media_asset_id),
  UNIQUE(product_id,position) DEFERRABLE INITIALLY DEFERRED
);
CREATE UNIQUE INDEX product_media_primary ON product_media(product_id) WHERE is_primary;
CREATE INDEX product_media_reverse ON product_media(media_asset_id,product_id);
CREATE TABLE route_namespace (${root},
  host_scope text NOT NULL, locale text NOT NULL, normalization_version text NOT NULL,
  UNIQUE(host_scope,locale)
);
CREATE TABLE route_claim (${root}, ${actor},
  namespace_id uuid NOT NULL REFERENCES route_namespace, normalized_path text NOT NULL,
  original_path text NOT NULL, kind text NOT NULL CHECK(kind IN ('product','category','brand','redirect')),
  product_id uuid REFERENCES product, category_id uuid REFERENCES category, brand_id uuid REFERENCES brand,
  target_route_id uuid REFERENCES route_claim, status text NOT NULL CHECK(status IN ('active','retired')),
  UNIQUE(namespace_id,normalized_path), CHECK(target_route_id<>id),
  CHECK(num_nonnulls(product_id,category_id,brand_id,target_route_id)=1),
  CHECK((kind='product')=(product_id IS NOT NULL) AND (kind='category')=(category_id IS NOT NULL)
    AND (kind='brand')=(brand_id IS NOT NULL) AND (kind='redirect')=(target_route_id IS NOT NULL))
);
CREATE UNIQUE INDEX route_product ON route_claim(product_id) WHERE product_id IS NOT NULL;
CREATE UNIQUE INDEX route_category ON route_claim(category_id) WHERE category_id IS NOT NULL;
CREATE UNIQUE INDEX route_brand ON route_claim(brand_id) WHERE brand_id IS NOT NULL;
CREATE INDEX route_alias ON route_claim(target_route_id) WHERE target_route_id IS NOT NULL;
CREATE TABLE seo_metadata (${root}, ${actor},
  route_id uuid NOT NULL UNIQUE REFERENCES route_claim, title text, description text, indexable boolean NOT NULL,
  canonical_mode text NOT NULL CHECK(canonical_mode='self'), canonical_route_id uuid,
  CHECK(canonical_route_id IS NULL)
);
CREATE TABLE route_history (
  id uuid PRIMARY KEY, recorded_at timestamptz NOT NULL DEFAULT now(), route_id uuid NOT NULL REFERENCES route_claim,
  operation_id uuid NOT NULL, previous_path text NOT NULL, next_path text NOT NULL, reason text NOT NULL,
  actor_principal_id uuid REFERENCES identity_principal, actor_service_code text, request_id uuid NOT NULL,
  CHECK(num_nonnulls(actor_principal_id,actor_service_code)=1), UNIQUE(route_id,operation_id)
);
CREATE TABLE search_generation (${root},
  normalization_version text NOT NULL, schema_version integer NOT NULL,
  state text NOT NULL CHECK(state IN ('building','active','retired','failed')),
  started_at timestamptz NOT NULL DEFAULT now(), activated_at timestamptz
);
CREATE TABLE search_control (${root},
  scope_code text NOT NULL UNIQUE, active_generation_id uuid NOT NULL REFERENCES search_generation,
  building_generation_id uuid REFERENCES search_generation
);
CREATE TABLE search_document (
  generation_id uuid NOT NULL REFERENCES search_generation, resource_kind text NOT NULL CHECK(resource_kind='product'),
  resource_id uuid NOT NULL REFERENCES product, source_revision_vector jsonb NOT NULL,
  title_normalized text NOT NULL, terms_normalized text NOT NULL, terms_alternate text NOT NULL,
  document_vector tsvector NOT NULL, route_id uuid NOT NULL REFERENCES route_claim, visible boolean NOT NULL,
  PRIMARY KEY(generation_id,resource_kind,resource_id)
);
CREATE INDEX search_terms ON search_document USING gin(document_vector);
CREATE INDEX search_title ON search_document USING gin(title_normalized gin_trgm_ops);
CREATE TABLE search_dirty_key (
  generation_id uuid NOT NULL REFERENCES search_generation, resource_kind text NOT NULL,
  resource_id uuid NOT NULL, change_version bigint NOT NULL CHECK(change_version>0), changed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(generation_id,resource_kind,resource_id)
);
  `,
    )
    .execute(db);
}
