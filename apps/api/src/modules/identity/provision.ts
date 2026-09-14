import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';
import { permissions, roleTemplates } from './permissions.js';
export async function provisionIdentityReferences(tx: TransactionContext): Promise<void> {
  await sql`insert into authorization_revision(id,scope_code) values(${randomUUID()},'staff') on conflict(scope_code) do nothing`.execute(
    tx,
  );
  await sql`select id from authorization_revision where scope_code='staff' for update`.execute(tx);
  for (const code of permissions)
    await sql`insert into permission(id,code,description,sensitivity) values(${randomUUID()},${code},${code},${code.endsWith('.read') ? 'normal' : 'sensitive'}) on conflict(code) do nothing`.execute(
      tx,
    );
  for (const [code, caps] of Object.entries(roleTemplates)) {
    const inserted = await sql<{
      id: string;
    }>`insert into admin_role(id,code,name,status,created_by_service_code,updated_by_service_code)
      values(${randomUUID()},${code},${code},'active','reference-provisioning','reference-provisioning') on conflict(code) do nothing returning id`.execute(
      tx,
    );
    // Existing configurable templates are operator-owned. Re-running never resets their permissions.
    if (inserted.rows[0])
      for (const cap of caps)
        await sql`insert into role_permission(role_id,permission_id,assigned_by_service_code)
      select ${inserted.rows[0].id},id,'reference-provisioning' from permission where code=${cap}`.execute(
          tx,
        );
  }
}
