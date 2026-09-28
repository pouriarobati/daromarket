import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { TransactionContext } from '../../foundation/transaction.js';
import { DomainError } from '../../foundation/domain-error.js';
import type { CursorPosition } from '../../foundation/cursor.js';
import type { Schemas } from '../../foundation/records.js';

type Row = {
  id: string;
  severity: Schemas['AdminNotification']['severity'];
  title: string;
  body: string;
  resource_type: string | null;
  resource_id: string | null;
  created_at: Date;
  expires_at: Date | null;
  read_at: Date | null;
  dismissed_at: Date | null;
};

function view(row: Row): Schemas['AdminNotification'] {
  return {
    id: row.id,
    severity: row.severity,
    title: row.title,
    body: row.body,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    createdAt: row.created_at.toISOString(),
    expiresAt: row.expires_at?.toISOString() ?? null,
    readAt: row.read_at?.toISOString() ?? null,
    dismissedAt: row.dismissed_at?.toISOString() ?? null,
  };
}

export async function createNotification(
  tx: TransactionContext,
  input: {
    dedupeKey: string;
    severity: Schemas['AdminNotification']['severity'];
    title: string;
    body: string;
    audienceCapability?: string | null;
    resourceType?: string | null;
    resourceId?: string | null;
    expiresAt?: Date | null;
  },
): Promise<void> {
  await sql`
    insert into admin_notification(
      id,severity,title,body,audience_capability,resource_type,resource_id,expires_at,dedupe_key
    ) values(
      ${randomUUID()},${input.severity},${input.title},${input.body},
      ${input.audienceCapability ?? null},${input.resourceType ?? null},
      ${input.resourceId ?? null},${input.expiresAt ?? null},${input.dedupeKey}
    )
    on conflict do nothing
  `.execute(tx);
}

export type NotificationListResult = {
  items: Schemas['AdminNotification'][];
  unreadCount: number;
  hasNextPage: boolean;
  nextPosition: CursorPosition | null;
};

export async function listNotifications(
  tx: TransactionContext,
  principalId: string,
  capabilities: readonly string[],
  query: Record<string, unknown>,
  position: CursorPosition | null,
): Promise<NotificationListResult> {
  const limit = typeof query['limit'] === 'number' ? Math.min(query['limit'], 100) : 25;
  const includeRead = query['includeRead'] === 'true';
  const capabilityList = capabilities.length ? capabilities : ['__none__'];
  const rows = (
    await sql<Row>`
      select n.id,n.severity,n.title,n.body,n.resource_type,n.resource_id,n.created_at,n.expires_at,
        r.read_at,r.dismissed_at
      from admin_notification n
      left join admin_notification_receipt r
        on r.notification_id=n.id and r.principal_id=${principalId}
      where (n.recipient_principal_id is null or n.recipient_principal_id=${principalId})
        and (n.audience_capability is null or n.audience_capability = any(${sql.val(capabilityList)}::text[]))
        and (n.expires_at is null or n.expires_at>now())
        and r.dismissed_at is null
        and (${includeRead} or r.read_at is null)
        ${
          position
            ? sql`and (n.created_at,n.id)<(${new Date(position.sort)}::timestamptz,${position.id}::uuid)`
            : sql``
        }
      order by n.created_at desc,n.id desc
      limit ${limit + 1}
    `.execute(tx)
  ).rows;
  const unreadCount = (
    await sql<{ count: string }>`
      select count(*)::text as count
      from admin_notification n
      left join admin_notification_receipt r
        on r.notification_id=n.id and r.principal_id=${principalId}
      where (n.recipient_principal_id is null or n.recipient_principal_id=${principalId})
        and (n.audience_capability is null or n.audience_capability = any(${sql.val(capabilityList)}::text[]))
        and (n.expires_at is null or n.expires_at>now())
        and r.dismissed_at is null and r.read_at is null
    `.execute(tx)
  ).rows[0]!.count;
  const hasNextPage = rows.length > limit;
  const visible = rows.slice(0, limit);
  const last = visible.at(-1);
  return {
    items: visible.map(view),
    unreadCount: Number(unreadCount),
    hasNextPage,
    nextPosition: hasNextPage && last ? { id: last.id, sort: last.created_at.toISOString() } : null,
  };
}

export async function updateNotificationState(
  tx: TransactionContext,
  principalId: string,
  capabilities: readonly string[],
  id: string,
  input: Schemas['AdminNotificationStateWrite'],
): Promise<Schemas['AdminNotification']> {
  const visible = await listNotifications(
    tx,
    principalId,
    capabilities,
    {
      includeRead: true,
      limit: 100,
    },
    null,
  );
  if (!visible.items.some((item) => item.id === id)) throw new DomainError('ResourceNotFound');
  await sql`
    insert into admin_notification_receipt(notification_id,principal_id,read_at,dismissed_at)
    values(
      ${id},${principalId},
      case when ${input.state} in ('read','dismissed') then now() else null end,
      case when ${input.state}='dismissed' then now() else null end
    )
    on conflict(notification_id,principal_id) do update
      set read_at=case
        when ${input.state} in ('read','dismissed')
        then coalesce(admin_notification_receipt.read_at,now())
        else admin_notification_receipt.read_at end,
      dismissed_at=case
        when ${input.state}='dismissed' then now()
        else admin_notification_receipt.dismissed_at end
  `.execute(tx);
  const result = await listNotifications(
    tx,
    principalId,
    capabilities,
    {
      includeRead: true,
      limit: 100,
    },
    null,
  );
  const item = result.items.find((entry) => entry.id === id);
  if (!item) {
    const row = (
      await sql<Row>`
        select n.id,n.severity,n.title,n.body,n.resource_type,n.resource_id,n.created_at,n.expires_at,
          r.read_at,r.dismissed_at
        from admin_notification n
        join admin_notification_receipt r
          on r.notification_id=n.id and r.principal_id=${principalId}
        where n.id=${id}
      `.execute(tx)
    ).rows[0];
    if (!row) throw new DomainError('ResourceNotFound');
    return view(row);
  }
  return item;
}
