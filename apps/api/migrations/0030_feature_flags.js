import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE feature_flag (
  id uuid PRIMARY KEY,
  flag_key text NOT NULL UNIQUE
    CHECK(flag_key ~ '^[a-z][a-z0-9._-]{2,63}$'),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  enabled boolean NOT NULL DEFAULT false,
  description text CHECK(description IS NULL OR length(description)<=500),
  owner text NOT NULL CHECK(length(owner) BETWEEN 1 AND 100),
  reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 1000),
  rollout_bps integer NOT NULL DEFAULT 0 CHECK(rollout_bps BETWEEN 0 AND 10000),
  environments text[] NOT NULL
    DEFAULT ARRAY['development','test','production']::text[]
    CHECK(cardinality(environments) BETWEEN 1 AND 3)
    CHECK(environments <@ ARRAY['development','test','production']::text[]),
  route_prefixes text[] NOT NULL DEFAULT '{}'::text[]
    CHECK(cardinality(route_prefixes)<=50),
  surfaces text[] NOT NULL DEFAULT '{}'::text[]
    CHECK(cardinality(surfaces)<=50),
  auth_states text[] NOT NULL
    DEFAULT ARRAY['anonymous','authenticated']::text[]
    CHECK(cardinality(auth_states) BETWEEN 1 AND 2)
    CHECK(auth_states <@ ARRAY['anonymous','authenticated']::text[]),
  target_customer_ids uuid[] NOT NULL DEFAULT '{}'::uuid[]
    CHECK(cardinality(target_customer_ids)<=500),
  deny_customer_ids uuid[] NOT NULL DEFAULT '{}'::uuid[]
    CHECK(cardinality(deny_customer_ids)<=500),
  target_session_ids uuid[] NOT NULL DEFAULT '{}'::uuid[]
    CHECK(cardinality(target_session_ids)<=500),
  deny_session_ids uuid[] NOT NULL DEFAULT '{}'::uuid[]
    CHECK(cardinality(deny_session_ids)<=500),
  target_anonymous_ids uuid[] NOT NULL DEFAULT '{}'::uuid[]
    CHECK(cardinality(target_anonymous_ids)<=500),
  deny_anonymous_ids uuid[] NOT NULL DEFAULT '{}'::uuid[]
    CHECK(cardinality(deny_anonymous_ids)<=500),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal,
  created_by_service_code text,
  updated_by uuid REFERENCES identity_principal,
  updated_by_service_code text,
  CHECK(starts_at IS NULL OR ends_at IS NULL OR starts_at<ends_at),
  CHECK(num_nonnulls(created_by,created_by_service_code)=1),
  CHECK(num_nonnulls(updated_by,updated_by_service_code)=1)
);

CREATE INDEX feature_flag_enabled_window
  ON feature_flag(enabled,starts_at,ends_at,flag_key);

CREATE TABLE feature_flag_exposure (
  id uuid PRIMARY KEY,
  flag_id uuid NOT NULL REFERENCES feature_flag,
  flag_version bigint NOT NULL CHECK(flag_version>0),
  variant text NOT NULL CHECK(variant IN ('control','treatment')),
  session_id uuid NOT NULL,
  path text NOT NULL CHECK(length(path) BETWEEN 1 AND 1000 AND left(path,1)='/'),
  surface text NOT NULL CHECK(surface ~ '^[a-z][a-z0-9._-]{0,63}$'),
  subject_kind text NOT NULL CHECK(subject_kind IN ('anonymous','customer')),
  evaluation_reason text NOT NULL CHECK(evaluation_reason IN (
    'customer_target','session_target','anonymous_target','rollout'
  )),
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX feature_flag_exposure_flag_time
  ON feature_flag_exposure(flag_id,flag_version,occurred_at DESC,id DESC);

CREATE INDEX feature_flag_exposure_session_time
  ON feature_flag_exposure(session_id,occurred_at DESC,id DESC);

INSERT INTO permission(id,code,description,sensitivity)
VALUES
  (gen_random_uuid(),'feature_flag.read','feature_flag.read','normal'),
  (gen_random_uuid(),'feature_flag.manage','feature_flag.manage','sensitive')
ON CONFLICT(code) DO NOTHING;

INSERT INTO role_permission(role_id,permission_id,assigned_by_service_code)
SELECT r.id,p.id,'migration-0030'
FROM admin_role r
JOIN permission p ON p.code IN ('feature_flag.read','feature_flag.manage')
WHERE r.code='administrator' AND r.status='active'
ON CONFLICT(role_id,permission_id) DO NOTHING;

INSERT INTO admin_grant_scope(admin_user_id,permission_id,actor_service_code)
SELECT ur.admin_user_id,p.id,'migration-0030'
FROM admin_user_role ur
JOIN admin_role r ON r.id=ur.role_id
JOIN permission p ON p.code IN ('feature_flag.read','feature_flag.manage')
WHERE r.code='administrator' AND r.status='active'
ON CONFLICT(admin_user_id,permission_id) DO NOTHING;

UPDATE authorization_revision
SET version=version+1,updated_at=now()
WHERE scope_code='staff';
`,
    )
    .execute(db);
}

export async function down(db) {
  await sql
    .raw(
      `
DELETE FROM admin_grant_scope
WHERE permission_id IN (
  SELECT id FROM permission WHERE code IN ('feature_flag.read','feature_flag.manage')
);

DELETE FROM role_permission
WHERE permission_id IN (
  SELECT id FROM permission WHERE code IN ('feature_flag.read','feature_flag.manage')
);

DELETE FROM permission
WHERE code IN ('feature_flag.read','feature_flag.manage');

DROP TABLE IF EXISTS feature_flag_exposure;
DROP TABLE IF EXISTS feature_flag;

UPDATE authorization_revision
SET version=version+1,updated_at=now()
WHERE scope_code='staff';
`,
    )
    .execute(db);
}
