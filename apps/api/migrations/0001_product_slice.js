import { sql } from 'kysely';

// Reviewed forward-only migration. Recovery is roll-forward; never downgrade live commerce data.
export async function up(db) {
  await sql
    .raw(
      `
CREATE TABLE identity_principal (
  id uuid PRIMARY KEY, realm text NOT NULL CHECK(realm IN ('staff','customer')),
  status text NOT NULL CHECK(status IN ('active','disabled')),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id,realm)
);
CREATE TABLE authorization_revision (
  id uuid PRIMARY KEY, scope_code text NOT NULL UNIQUE,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE identity_identifier (
  id uuid PRIMARY KEY, principal_id uuid NOT NULL, realm text NOT NULL CHECK(realm='staff'),
  kind text NOT NULL CHECK(kind='staff_login'), normalized_lookup_hash bytea NOT NULL,
  encrypted_value bytea NOT NULL, verified_at timestamptz NOT NULL,
  normalization_version text NOT NULL CHECK(normalization_version='staff-identifier-v1'),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(principal_id,realm) REFERENCES identity_principal(id,realm),
  UNIQUE(realm,kind,normalized_lookup_hash), UNIQUE(principal_id)
);
CREATE TABLE identity_credential (
  id uuid PRIMARY KEY, principal_id uuid NOT NULL REFERENCES identity_principal,
  kind text NOT NULL CHECK(kind='password'), verifier bytea NOT NULL,
  algorithm_version text NOT NULL, revoked_at timestamptz,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX identity_credential_active ON identity_credential(principal_id) WHERE revoked_at IS NULL;
CREATE TABLE identity_mfa_factor (
  id uuid PRIMARY KEY, principal_id uuid NOT NULL, principal_realm text NOT NULL DEFAULT 'staff' CHECK(principal_realm='staff'),
  kind text NOT NULL CHECK(kind='totp'), encrypted_seed bytea NOT NULL, key_version text NOT NULL,
  last_accepted_counter bigint, enrolled_at timestamptz, revoked_at timestamptz,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(principal_id,principal_realm) REFERENCES identity_principal(id,realm), UNIQUE(id,principal_id)
);
CREATE UNIQUE INDEX identity_mfa_active ON identity_mfa_factor(principal_id) WHERE revoked_at IS NULL;
CREATE TABLE identity_preauth (
  id uuid PRIMARY KEY, realm text NOT NULL CHECK(realm='staff'), token_hash bytea NOT NULL UNIQUE,
  csrf_secret_hash bytea NOT NULL, expires_at timestamptz NOT NULL, consumed_at timestamptz,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE identity_challenge (
  id uuid PRIMARY KEY, principal_id uuid NOT NULL REFERENCES identity_principal,
  realm text NOT NULL CHECK(realm='staff'), purpose text NOT NULL CHECK(purpose='staff_login'),
  preauth_id uuid NOT NULL REFERENCES identity_preauth, mfa_factor_id uuid NOT NULL,
  subject_lookup_hash bytea NOT NULL, expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5), consumed_at timestamptz,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(mfa_factor_id,principal_id) REFERENCES identity_mfa_factor(id,principal_id),
  FOREIGN KEY(principal_id,realm) REFERENCES identity_principal(id,realm)
);
CREATE INDEX identity_challenge_preauth ON identity_challenge(preauth_id,expires_at);
CREATE TABLE identity_session (
  id uuid PRIMARY KEY, principal_id uuid NOT NULL, realm text NOT NULL CHECK(realm='staff'),
  token_hash bytea NOT NULL UNIQUE, csrf_secret_hash bytea NOT NULL,
  issued_at timestamptz NOT NULL, absolute_expires_at timestamptz NOT NULL,
  idle_expires_at timestamptz NOT NULL, proof_strength text NOT NULL CHECK(proof_strength='password_totp'),
  proof_verified_at timestamptz NOT NULL, revoked_at timestamptz,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(principal_id,realm) REFERENCES identity_principal(id,realm),
  CHECK(absolute_expires_at>issued_at AND idle_expires_at>issued_at AND idle_expires_at<=absolute_expires_at)
);
CREATE INDEX identity_session_principal ON identity_session(principal_id,revoked_at);
CREATE TABLE identity_rate_limit (
  scope_code text NOT NULL, subject_hash bytea NOT NULL, window_start timestamptz NOT NULL,
  attempts integer NOT NULL CHECK(attempts>0), PRIMARY KEY(scope_code,subject_hash)
);
CREATE TABLE admin_user (
  id uuid PRIMARY KEY, principal_id uuid NOT NULL UNIQUE, principal_realm text NOT NULL CHECK(principal_realm='staff'),
  display_name text NOT NULL, status text NOT NULL CHECK(status IN ('active','disabled')), disabled_at timestamptz,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal, created_by_service_code text,
  updated_by uuid REFERENCES identity_principal, updated_by_service_code text,
  CHECK(num_nonnulls(created_by,created_by_service_code)=1), CHECK(num_nonnulls(updated_by,updated_by_service_code)=1),
  FOREIGN KEY(principal_id,principal_realm) REFERENCES identity_principal(id,realm)
);
CREATE TABLE permission (
  id uuid PRIMARY KEY, code text NOT NULL UNIQUE, description text NOT NULL, sensitivity text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE admin_role (
  id uuid PRIMARY KEY, code text NOT NULL UNIQUE, name text NOT NULL, status text NOT NULL CHECK(status IN ('active','retired')),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES identity_principal, created_by_service_code text,
  updated_by uuid REFERENCES identity_principal, updated_by_service_code text,
  CHECK(num_nonnulls(created_by,created_by_service_code)=1), CHECK(num_nonnulls(updated_by,updated_by_service_code)=1)
);
CREATE TABLE role_permission (
  role_id uuid NOT NULL REFERENCES admin_role, permission_id uuid NOT NULL REFERENCES permission,
  assigned_by uuid REFERENCES identity_principal, assigned_by_service_code text,
  assigned_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(role_id,permission_id),
  CHECK(num_nonnulls(assigned_by,assigned_by_service_code)=1)
);
CREATE INDEX role_permission_reverse ON role_permission(permission_id,role_id);
CREATE TABLE admin_user_role (
  admin_user_id uuid NOT NULL REFERENCES admin_user, role_id uuid NOT NULL REFERENCES admin_role,
  assigned_by uuid REFERENCES identity_principal, assigned_by_service_code text,
  assigned_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(admin_user_id,role_id),
  CHECK(num_nonnulls(assigned_by,assigned_by_service_code)=1)
);
CREATE INDEX admin_user_role_reverse ON admin_user_role(role_id,admin_user_id);
CREATE TABLE admin_grant_scope (
  admin_user_id uuid NOT NULL REFERENCES admin_user, permission_id uuid NOT NULL REFERENCES permission,
  assigned_at timestamptz NOT NULL DEFAULT now(), actor_principal_id uuid REFERENCES identity_principal,
  actor_service_code text, PRIMARY KEY(admin_user_id,permission_id),
  CHECK(num_nonnulls(actor_principal_id,actor_service_code)=1)
);
CREATE TABLE audit_log (
  id uuid PRIMARY KEY, recorded_at timestamptz NOT NULL DEFAULT now(), occurred_at timestamptz NOT NULL DEFAULT now(),
  actor_principal_id uuid REFERENCES identity_principal, actor_service_code text,
  realm text NOT NULL CHECK(realm IN ('staff','service')), action_code text NOT NULL,
  resource_type text NOT NULL, resource_id uuid NOT NULL, before_diff jsonb, after_diff jsonb,
  schema_version integer NOT NULL DEFAULT 1 CHECK(schema_version=1), reason text,
  operation_id uuid NOT NULL, request_id uuid NOT NULL, trace_id text, correction_of_id uuid REFERENCES audit_log,
  CHECK(num_nonnulls(actor_principal_id,actor_service_code)=1),
  CHECK(pg_column_size(before_diff)<=65536 AND pg_column_size(after_diff)<=65536),
  UNIQUE(operation_id,action_code,resource_type,resource_id)
);
CREATE INDEX audit_resource ON audit_log(resource_type,resource_id,recorded_at DESC,id DESC);
CREATE INDEX audit_actor ON audit_log(actor_principal_id,recorded_at DESC,id DESC);
CREATE INDEX audit_request ON audit_log(request_id);
CREATE TABLE idempotency_record (
  id uuid PRIMARY KEY, realm text NOT NULL, owner_scope_hash bytea NOT NULL, operation_code text NOT NULL,
  key_hash bytea NOT NULL, request_digest bytea NOT NULL, state text NOT NULL CHECK(state IN ('processing','completed')),
  response_status integer, response_body jsonb, resource_id uuid, expires_at timestamptz NOT NULL,
  lease_token uuid, leased_until timestamptz,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(realm,owner_scope_hash,operation_code,key_hash),
  CHECK(state<>'completed' OR (response_status BETWEEN 200 AND 299 AND response_body IS NOT NULL))
);
CREATE TABLE outbox_event (
  id uuid PRIMARY KEY, recorded_at timestamptz NOT NULL DEFAULT now(), event_type text NOT NULL,
  aggregate_type text NOT NULL, aggregate_id uuid NOT NULL, aggregate_version bigint NOT NULL CHECK(aggregate_version>0),
  schema_version integer NOT NULL CHECK(schema_version=1), payload jsonb NOT NULL CHECK(pg_column_size(payload)<=65536),
  occurred_at timestamptz NOT NULL DEFAULT now(), operation_id uuid NOT NULL, request_id uuid NOT NULL,
  correlation_id uuid NOT NULL, causation_id uuid, registry_version text NOT NULL,
  UNIQUE(aggregate_type,aggregate_id,aggregate_version,event_type)
);
CREATE TABLE outbox_delivery (
  id uuid PRIMARY KEY, event_id uuid NOT NULL REFERENCES outbox_event, consumer_code text NOT NULL,
  state text NOT NULL CHECK(state IN ('pending','leased','enqueued','completed','dead_letter','resolved')),
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0), next_attempt_at timestamptz NOT NULL DEFAULT now(),
  lease_token uuid, leased_until timestamptz, queue_job_ref text, last_error_code text, completed_at timestamptz,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(event_id,consumer_code), CHECK((lease_token IS NULL)=(leased_until IS NULL)),
  CHECK(state NOT IN ('leased','enqueued') OR lease_token IS NOT NULL),
  CHECK((state='completed')=(completed_at IS NOT NULL))
);
CREATE INDEX outbox_due ON outbox_delivery(next_attempt_at,id) WHERE state IN ('pending','leased','enqueued');
CREATE INDEX outbox_status ON outbox_delivery(state,updated_at,id);
CREATE TABLE consumer_receipt (
  id uuid PRIMARY KEY, event_id uuid NOT NULL REFERENCES outbox_event, consumer_code text NOT NULL,
  effect_key text NOT NULL, schema_version integer NOT NULL CHECK(schema_version=1),
  completed_at timestamptz NOT NULL DEFAULT now(), recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(event_id,consumer_code,effect_key)
);
  `,
    )
    .execute(db);
}
