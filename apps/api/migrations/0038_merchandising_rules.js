import { sql } from 'kysely';

export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE merchandising_rule_revision (
  id uuid PRIMARY KEY,
  scope_type text NOT NULL CHECK(scope_type IN ('category','product_collection')),
  scope_id uuid NOT NULL,
  version bigint NOT NULL CHECK(version>0),
  state text NOT NULL CHECK(state IN ('draft','active','retired')),
  reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 1000),
  activated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal,
  created_by_service_code text,
  CHECK(num_nonnulls(created_by,created_by_service_code)=1),
  UNIQUE(scope_type,scope_id,version)
);

CREATE UNIQUE INDEX merchandising_rule_one_active
  ON merchandising_rule_revision(scope_type,scope_id)
  WHERE state='active';

CREATE TABLE merchandising_rule_entry (
  revision_id uuid NOT NULL REFERENCES merchandising_rule_revision ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES product,
  action text NOT NULL CHECK(action IN ('pin','boost')),
  position integer,
  priority integer NOT NULL DEFAULT 0 CHECK(priority BETWEEN -1000 AND 1000),
  PRIMARY KEY(revision_id,product_id),
  CHECK(
    (action='pin' AND position IS NOT NULL AND position>0 AND priority=0)
    OR
    (action='boost' AND position IS NULL)
  )
);

CREATE UNIQUE INDEX merchandising_rule_pin_position
  ON merchandising_rule_entry(revision_id,position)
  WHERE action='pin';

CREATE INDEX merchandising_rule_entry_order
  ON merchandising_rule_entry(revision_id,action,position,priority DESC,product_id);

INSERT INTO permission(id,code,description,sensitivity)
VALUES
  (gen_random_uuid(),'merchandising.rules.read','merchandising.rules.read','normal'),
  (gen_random_uuid(),'merchandising.rules.manage','merchandising.rules.manage','sensitive')
ON CONFLICT(code) DO NOTHING;

INSERT INTO role_permission(role_id,permission_id,assigned_by_service_code)
SELECT r.id,p.id,'migration-0038'
FROM admin_role r
JOIN permission p ON p.code IN ('merchandising.rules.read','merchandising.rules.manage')
WHERE r.code='administrator' AND r.status='active'
ON CONFLICT(role_id,permission_id) DO NOTHING;

INSERT INTO admin_grant_scope(admin_user_id,permission_id,actor_service_code)
SELECT ur.admin_user_id,p.id,'migration-0038'
FROM admin_user_role ur
JOIN admin_role r ON r.id=ur.role_id
JOIN permission p ON p.code IN ('merchandising.rules.read','merchandising.rules.manage')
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
  SELECT id FROM permission WHERE code IN ('merchandising.rules.read','merchandising.rules.manage')
);

DELETE FROM role_permission
WHERE permission_id IN (
  SELECT id FROM permission WHERE code IN ('merchandising.rules.read','merchandising.rules.manage')
);

DELETE FROM permission
WHERE code IN ('merchandising.rules.read','merchandising.rules.manage');

DROP TABLE IF EXISTS merchandising_rule_entry;
DROP TABLE IF EXISTS merchandising_rule_revision;

UPDATE authorization_revision
SET version=version+1,updated_at=now()
WHERE scope_code='staff';
`,
    )
    .execute(db);
}
