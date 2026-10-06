import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE category_ranking_revision (
  id uuid PRIMARY KEY,
  category_id uuid NOT NULL REFERENCES category,
  version bigint NOT NULL CHECK(version>0),
  state text NOT NULL CHECK(state IN ('draft','active','retired')),
  formula_version text NOT NULL CHECK(length(formula_version) BETWEEN 1 AND 100),
  source_snapshot_at timestamptz NOT NULL,
  sealed_at timestamptz,
  activated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal,
  created_by_service_code text,
  CHECK(num_nonnulls(created_by,created_by_service_code)=1),
  CHECK((state='draft' AND activated_at IS NULL) OR (state<>'draft' AND sealed_at IS NOT NULL)),
  UNIQUE(category_id,version)
);

CREATE UNIQUE INDEX category_ranking_one_active
  ON category_ranking_revision(category_id)
  WHERE state='active';

CREATE TABLE category_ranking_score (
  revision_id uuid NOT NULL REFERENCES category_ranking_revision ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES product,
  rank integer NOT NULL CHECK(rank>0),
  score numeric(30,10) NOT NULL,
  PRIMARY KEY(revision_id,product_id),
  UNIQUE(revision_id,rank)
);

CREATE INDEX category_ranking_score_order
  ON category_ranking_score(revision_id,rank,product_id);

INSERT INTO permission(id,code,description,sensitivity)
VALUES
  (gen_random_uuid(),'catalog.ranking.read','catalog.ranking.read','normal'),
  (gen_random_uuid(),'catalog.ranking.manage','catalog.ranking.manage','sensitive')
ON CONFLICT(code) DO NOTHING;

INSERT INTO role_permission(role_id,permission_id,assigned_by_service_code)
SELECT r.id,p.id,'migration-0031'
FROM admin_role r
JOIN permission p ON p.code IN ('catalog.ranking.read','catalog.ranking.manage')
WHERE r.code='administrator' AND r.status='active'
ON CONFLICT(role_id,permission_id) DO NOTHING;

INSERT INTO admin_grant_scope(admin_user_id,permission_id,actor_service_code)
SELECT ur.admin_user_id,p.id,'migration-0031'
FROM admin_user_role ur
JOIN admin_role r ON r.id=ur.role_id
JOIN permission p ON p.code IN ('catalog.ranking.read','catalog.ranking.manage')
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
  SELECT id FROM permission WHERE code IN ('catalog.ranking.read','catalog.ranking.manage')
);

DELETE FROM role_permission
WHERE permission_id IN (
  SELECT id FROM permission WHERE code IN ('catalog.ranking.read','catalog.ranking.manage')
);

DELETE FROM permission
WHERE code IN ('catalog.ranking.read','catalog.ranking.manage');

DROP TABLE IF EXISTS category_ranking_score;
DROP TABLE IF EXISTS category_ranking_revision;

UPDATE authorization_revision
SET version=version+1,updated_at=now()
WHERE scope_code='staff';
`,
    )
    .execute(db);
}
