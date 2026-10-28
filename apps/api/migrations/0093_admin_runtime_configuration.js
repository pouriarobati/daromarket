import { sql } from 'kysely';

export async function up(db) {
  const owner = (await sql`select current_user as name`.execute(db)).rows[0]?.name;
  const runtime =
    owner === 'daromarket_migrator'
      ? 'daromarket_runtime'
      : owner === 'daromarket_test_migrator'
        ? 'daromarket_test_runtime'
        : null;
  if (!runtime) throw new Error('Approved migration role required');

  await sql`
    create table admin_runtime_configuration (
      scope text not null check (scope in ('local','staging','production')),
      key text not null check (key ~ '^DARO_[A-Z0-9_]{1,78}$'),
      cipher_text text not null check (length(cipher_text) >= 40 and length(cipher_text) <= 8192),
      version bigint not null default 1 check (version >= 1),
      updated_at timestamptz not null default now(),
      updated_by uuid not null references identity_principal(id),
      primary key (scope,key)
    )
  `.execute(db);
  await sql
    .raw('GRANT SELECT,INSERT,UPDATE ON admin_runtime_configuration TO ' + runtime)
    .execute(db);
  // Permission catalog is inserted without widening any existing role implicitly.
  await sql`insert into permission(id,code,description,sensitivity)
    values(gen_random_uuid(),'system.config.read','Read redacted runtime configuration','sensitive'),
          (gen_random_uuid(),'system.config.manage','Edit allowlisted runtime settings','sensitive'),
          (gen_random_uuid(),'system.config.rotate','Replace provider credentials','sensitive')
    on conflict(code) do nothing`.execute(db);
  // Existing administrators may inspect safe status metadata; mutation and
  // credential rotation still require an explicit access-control decision.
  await sql`insert into role_permission(role_id,permission_id,assigned_by_service_code)
    select r.id,p.id,'reference-provisioning' from admin_role r cross join permission p
    where r.code='administrator' and r.status='active' and p.code='system.config.read'
    on conflict do nothing`.execute(db);
}

export async function down(db) {
  await sql`drop table admin_runtime_configuration`.execute(db);
  await sql`delete from permission where code in ('system.config.read','system.config.manage','system.config.rotate')
    and id not in (select permission_id from role_permission)`.execute(db);
}
