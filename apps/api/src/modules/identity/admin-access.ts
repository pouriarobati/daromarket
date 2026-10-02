import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { audit, type Schemas } from '../../foundation/records.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import { DomainError, requireVersion, requiredRow } from '../../foundation/domain-error.js';
import type { cursorCodec } from '../../foundation/cursor.js';
import { permissions } from './permissions.js';

type Cursor = ReturnType<typeof cursorCodec>;

async function actorAdminId(tx: TransactionContext, principalId: string): Promise<string> {
  return requiredRow(
    (
      await sql<{
        id: string;
      }>`select id from admin_user where principal_id=${principalId} and status='active'`.execute(
        tx,
      )
    ).rows[0],
  ).id;
}

async function grantableCapabilities(
  tx: TransactionContext,
  principalId: string,
): Promise<Set<string>> {
  const adminId = await actorAdminId(tx, principalId);
  const rows = (
    await sql<{
      code: string;
    }>`select p.code from admin_grant_scope gs join permission p on p.id=gs.permission_id where gs.admin_user_id=${adminId}`.execute(
      tx,
    )
  ).rows;
  return new Set(rows.map((row) => row.code));
}

async function assertGrantable(
  tx: TransactionContext,
  actor: Actor,
  capabilityCodes: readonly string[],
): Promise<void> {
  if (!actor.principalId) throw new DomainError('PermissionDenied');
  if (capabilityCodes.some((code) => !permissions.includes(code as (typeof permissions)[number])))
    throw new DomainError('ValidationError');
  const grantable = await grantableCapabilities(tx, actor.principalId);
  if (capabilityCodes.some((code) => !grantable.has(code)))
    throw new DomainError('PermissionDenied');
}

async function assertAccessAdminExists(tx: TransactionContext): Promise<void> {
  const row = (
    await sql<{ count: string }>`
      select count(*)::text count from (
        select u.id
        from admin_user u
        join identity_principal ip on ip.id=u.principal_id and ip.realm='staff' and ip.status='active'
        join admin_user_role ur on ur.admin_user_id=u.id
        join admin_role r on r.id=ur.role_id and r.status='active'
        join role_permission rp on rp.role_id=r.id
        join permission p on p.id=rp.permission_id
        where u.status='active' and p.code in ('staff.manage','role.manage','staff.roles.assign')
        group by u.id
        having count(distinct p.code)=3
      ) access_admins
    `.execute(tx)
  ).rows[0];
  if (!row || Number(row.count) < 1)
    throw new DomainError('Conflict', { reasonCode: 'LastAccessAdminRequired' });
}

export async function staffView(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['StaffAccessView']> {
  const row = requiredRow(
    (
      await sql<{
        id: string;
        principal_id: string;
        version: string;
        display_name: string;
        status: 'active' | 'disabled';
        updated_at: Date;
      }>`select id,principal_id,version::text,display_name,status,updated_at from admin_user where id=${id}`.execute(
        tx,
      )
    ).rows[0],
  );
  const roles = (
    await sql<{ id: string; code: string; name: string }>`
      select r.id,r.code,r.name from admin_user_role ur
      join admin_role r on r.id=ur.role_id
      where ur.admin_user_id=${id}
      order by r.code asc,r.id asc
    `.execute(tx)
  ).rows;
  const capabilities = (
    await sql<{ code: string }>`
      select distinct p.code from admin_user_role ur
      join admin_role r on r.id=ur.role_id and r.status='active'
      join role_permission rp on rp.role_id=r.id
      join permission p on p.id=rp.permission_id
      where ur.admin_user_id=${id}
      order by p.code asc
    `.execute(tx)
  ).rows.map((value) => value.code);
  return {
    id: row.id,
    principalId: row.principal_id,
    version: row.version,
    displayName: row.display_name,
    status: row.status,
    roles,
    capabilities,
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function staffList(
  tx: TransactionContext,
  query: Record<string, unknown>,
  cursor: Cursor,
): Promise<Schemas['StaffAccessViewPage']> {
  const position = cursor.decode(query['cursor']);
  const limit = typeof query['limit'] === 'number' ? query['limit'] : 25;
  const q = typeof query['q'] === 'string' ? query['q'].trim() : '';
  const status = typeof query['status'] === 'string' ? query['status'] : '';
  const rows = (
    await sql<{ id: string; sort: string }>`
      select id,updated_at::text sort from admin_user
      where true
      ${q ? sql`and display_name ilike ${'%' + q + '%'}` : sql``}
      ${status ? sql`and status=${status}` : sql``}
      ${position ? sql`and (updated_at,id)<(${position.sort}::timestamptz,${position.id}::uuid)` : sql``}
      order by updated_at desc,id desc limit ${limit + 1}
    `.execute(tx)
  ).rows;
  const hasNextPage = rows.length > limit;
  const selected = rows.slice(0, limit);
  const last = selected.at(-1);
  return {
    items: await Promise.all(selected.map((row) => staffView(tx, row.id))),
    pageInfo: {
      hasNextPage,
      nextCursor: hasNextPage && last ? cursor.encode(last) : null,
    },
  };
}

export async function updateStaff(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['StaffAccessPatch'],
): Promise<Schemas['StaffAccessView']> {
  const current = requiredRow(
    (
      await sql<{
        version: string;
        status: string;
      }>`select version::text,status from admin_user where id=${id} for update`.execute(tx)
    ).rows[0],
  );
  requireVersion(current.version, expected);
  if (current.status !== 'active') throw new DomainError('InvalidStateTransition');
  const displayName = input.displayName.trim();
  if (!displayName) throw new DomainError('ValidationError');
  await sql`update admin_user set display_name=${displayName},version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=null where id=${id}`.execute(
    tx,
  );
  await audit(tx, actor, 'staff.update', 'AdminUser', id, ['display_name'], input.reason);
  return staffView(tx, id);
}

export async function assignStaffRoles(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['StaffRoleAssignment'],
): Promise<Schemas['StaffAccessView']> {
  const current = requiredRow(
    (
      await sql<{
        version: string;
        status: string;
      }>`select version::text,status from admin_user where id=${id} for update`.execute(tx)
    ).rows[0],
  );
  requireVersion(current.version, expected);
  if (current.status !== 'active') throw new DomainError('InvalidStateTransition');
  const roleIds = [...new Set(input.roleIds)];
  if (roleIds.length !== input.roleIds.length) throw new DomainError('ValidationError');
  const roleRows = roleIds.length
    ? (
        await sql<{
          id: string;
          code: string;
        }>`select id,code from admin_role where id in (${sql.join(roleIds)}) and status='active'`.execute(
          tx,
        )
      ).rows
    : [];
  if (roleRows.length !== roleIds.length) throw new DomainError('ValidationError');
  const capabilityRows = roleIds.length
    ? (
        await sql<{ code: string }>`
          select distinct p.code from role_permission rp
          join permission p on p.id=rp.permission_id
          where rp.role_id in (${sql.join(roleIds)})
        `.execute(tx)
      ).rows
    : [];
  await assertGrantable(
    tx,
    actor,
    capabilityRows.map((row) => row.code),
  );
  await sql`delete from admin_user_role where admin_user_id=${id}`.execute(tx);
  for (const roleId of roleIds)
    await sql`insert into admin_user_role(admin_user_id,role_id,assigned_by) values(${id},${roleId},${actor.principalId})`.execute(
      tx,
    );
  await sql`update admin_user set version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=null where id=${id}`.execute(
    tx,
  );
  await assertAccessAdminExists(tx);
  await sql`update authorization_revision set version=version+1,updated_at=now() where scope_code='staff'`.execute(
    tx,
  );
  await audit(tx, actor, 'staff.roles.assign', 'AdminUser', id, ['roles'], input.reason);
  return staffView(tx, id);
}

export async function disableStaffUser(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<Schemas['StaffAccessView']> {
  const current = requiredRow(
    (
      await sql<{
        principal_id: string;
        version: string;
        status: string;
      }>`select principal_id,version::text,status from admin_user where id=${id} for update`.execute(
        tx,
      )
    ).rows[0],
  );
  requireVersion(current.version, expected);
  if (current.status !== 'active') throw new DomainError('InvalidStateTransition');
  await sql`update identity_principal set status='disabled',version=version+1,updated_at=now() where id=${current.principal_id} and realm='staff'`.execute(
    tx,
  );
  await sql`update admin_user set status='disabled',disabled_at=now(),version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=null where id=${id}`.execute(
    tx,
  );
  await sql`update identity_session set revoked_at=coalesce(revoked_at,now()),updated_at=now() where principal_id=${current.principal_id} and revoked_at is null`.execute(
    tx,
  );
  await assertAccessAdminExists(tx);
  await sql`update authorization_revision set version=version+1,updated_at=now() where scope_code='staff'`.execute(
    tx,
  );
  await audit(tx, actor, 'staff.disable', 'AdminUser', id, ['status', 'sessions_revoked'], reason);
  return staffView(tx, id);
}

export async function roleView(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['AdminRoleView']> {
  const row = requiredRow(
    (
      await sql<{
        id: string;
        version: string;
        code: string;
        name: string;
        status: 'active' | 'retired';
        updated_at: Date;
      }>`select id,version::text,code,name,status,updated_at from admin_role where id=${id}`.execute(
        tx,
      )
    ).rows[0],
  );
  const capabilities = (
    await sql<{ code: string }>`
      select p.code from role_permission rp join permission p on p.id=rp.permission_id
      where rp.role_id=${id} order by p.code asc
    `.execute(tx)
  ).rows.map((value) => value.code);
  const assigned = (
    await sql<{ count: string }>`
      select count(*)::text count from admin_user_role ur
      join admin_user u on u.id=ur.admin_user_id and u.status='active'
      where ur.role_id=${id}
    `.execute(tx)
  ).rows[0]!.count;
  return {
    id: row.id,
    version: row.version,
    code: row.code,
    name: row.name,
    status: row.status,
    capabilities,
    assignedStaffCount: Number(assigned),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function roleList(
  tx: TransactionContext,
  query: Record<string, unknown>,
  cursor: Cursor,
): Promise<Schemas['AdminRoleViewPage']> {
  const position = cursor.decode(query['cursor']);
  const limit = typeof query['limit'] === 'number' ? query['limit'] : 100;
  const rows = (
    await sql<{ id: string; sort: string }>`
      select id,code sort from admin_role
      ${position ? sql`where (code,id)>(${position.sort},${position.id}::uuid)` : sql``}
      order by code asc,id asc limit ${limit + 1}
    `.execute(tx)
  ).rows;
  const hasNextPage = rows.length > limit;
  const selected = rows.slice(0, limit);
  const last = selected.at(-1);
  return {
    items: await Promise.all(selected.map((row) => roleView(tx, row.id))),
    pageInfo: {
      hasNextPage,
      nextCursor: hasNextPage && last ? cursor.encode(last) : null,
    },
  };
}

export async function createRole(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['AdminRoleCreate'],
): Promise<Schemas['AdminRoleView']> {
  const code = input.code.trim().toLowerCase();
  const name = input.name.trim();
  if (!/^[a-z][a-z0-9_-]{2,63}$/.test(code) || !name) throw new DomainError('ValidationError');
  const capabilities = [...new Set(input.capabilities)];
  if (capabilities.length !== input.capabilities.length) throw new DomainError('ValidationError');
  await assertGrantable(tx, actor, capabilities);
  const existing = (
    await sql<{ id: string }>`select id from admin_role where code=${code} limit 1`.execute(tx)
  ).rows[0];
  if (existing) throw new DomainError('Conflict', { reasonCode: 'RoleCodeExists' });
  const id = randomUUID();
  await sql`insert into admin_role(id,code,name,status,created_by,updated_by) values(${id},${code},${name},'active',${actor.principalId},${actor.principalId})`.execute(
    tx,
  );
  for (const capability of capabilities)
    await sql`insert into role_permission(role_id,permission_id,assigned_by)
      select ${id},id,${actor.principalId} from permission where code=${capability}`.execute(tx);
  await audit(
    tx,
    actor,
    'role.create',
    'AdminRole',
    id,
    ['code', 'name', 'capabilities'],
    input.reason,
  );
  return roleView(tx, id);
}

export async function updateRole(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['AdminRoleWrite'],
): Promise<Schemas['AdminRoleView']> {
  const current = requiredRow(
    (
      await sql<{
        version: string;
        status: string;
      }>`select version::text,status from admin_role where id=${id} for update`.execute(tx)
    ).rows[0],
  );
  requireVersion(current.version, expected);
  if (current.status !== 'active') throw new DomainError('InvalidStateTransition');
  const name = input.name.trim();
  const capabilities = [...new Set(input.capabilities)];
  if (!name || capabilities.length !== input.capabilities.length)
    throw new DomainError('ValidationError');
  await assertGrantable(tx, actor, capabilities);
  await sql`update admin_role set name=${name},version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=null where id=${id}`.execute(
    tx,
  );
  await sql`delete from role_permission where role_id=${id}`.execute(tx);
  for (const capability of capabilities)
    await sql`insert into role_permission(role_id,permission_id,assigned_by)
      select ${id},id,${actor.principalId} from permission where code=${capability}`.execute(tx);
  await assertAccessAdminExists(tx);
  await sql`update authorization_revision set version=version+1,updated_at=now() where scope_code='staff'`.execute(
    tx,
  );
  await audit(tx, actor, 'role.update', 'AdminRole', id, ['name', 'capabilities'], input.reason);
  return roleView(tx, id);
}

export async function retireRole(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  reason: string,
): Promise<Schemas['AdminRoleView']> {
  const current = requiredRow(
    (
      await sql<{
        version: string;
        status: string;
      }>`select version::text,status from admin_role where id=${id} for update`.execute(tx)
    ).rows[0],
  );
  requireVersion(current.version, expected);
  if (current.status !== 'active') throw new DomainError('InvalidStateTransition');
  const assigned = (
    await sql`select ur.admin_user_id from admin_user_role ur join admin_user u on u.id=ur.admin_user_id and u.status='active' where ur.role_id=${id} limit 1`.execute(
      tx,
    )
  ).rows[0];
  if (assigned) throw new DomainError('Conflict', { reasonCode: 'RoleStillAssigned' });
  await sql`update admin_role set status='retired',version=version+1,updated_at=now(),updated_by=${actor.principalId},updated_by_service_code=null where id=${id}`.execute(
    tx,
  );
  await sql`update authorization_revision set version=version+1,updated_at=now() where scope_code='staff'`.execute(
    tx,
  );
  await audit(tx, actor, 'role.retire', 'AdminRole', id, ['status'], reason);
  return roleView(tx, id);
}

export async function permissionList(
  tx: TransactionContext,
): Promise<Schemas['PermissionCatalogView']> {
  const items = (
    await sql<{ code: string; description: string; sensitivity: string }>`
      select code,description,sensitivity from permission order by code asc
    `.execute(tx)
  ).rows;
  return { items };
}
