import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { audit, value, type Schemas } from '../../foundation/records.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import { DomainError, requireVersion, requiredRow } from '../../foundation/domain-error.js';
import type { cursorCodec } from '../../foundation/cursor.js';
type Cursor = ReturnType<typeof cursorCodec>;
export async function retryMediaDelivery(tx: TransactionContext, id: string) {
  const changed =
    await sql`update outbox_delivery d set state='pending',attempts=0,lease_token=null,leased_until=null,next_attempt_at=now(),version=version+1,updated_at=now()
    from outbox_event e where e.id=d.event_id and e.aggregate_id=${id} and d.consumer_code='media.processor' and d.state='dead_letter' and not exists(select 1 from consumer_receipt r where r.event_id=e.id and r.consumer_code=d.consumer_code) returning d.id`.execute(
      tx,
    );
  if (!changed.rows.length) throw new DomainError('Conflict');
}
export async function jobView(tx: TransactionContext, id: string): Promise<Schemas['JobView']> {
  return value(
    tx,
    sql`select jsonb_build_object('id',id,'version',version::text,'eventId',event_id,'consumerCode',consumer_code,'state',state,'attempts',attempts,'nextAttemptAt',next_attempt_at,'lastErrorCode',last_error_code) value from outbox_delivery where id=${id}`,
  );
}
export async function jobList(
  tx: TransactionContext,
  query: Record<string, unknown>,
  cursor: Cursor,
): Promise<Schemas['JobViewPage']> {
  const position = cursor.decode(query['cursor']),
    limit = typeof query['limit'] === 'number' ? query['limit'] : 25;
  const rows = (
    await sql<{
      id: string;
      sort: string;
      value: Schemas['JobView'];
    }>`select id,updated_at::text sort,jsonb_build_object('id',id,'version',version::text,'eventId',event_id,'consumerCode',consumer_code,'state',state,'attempts',attempts,'nextAttemptAt',next_attempt_at,'lastErrorCode',last_error_code) value from outbox_delivery where true
    ${query['state'] ? sql`and state=${query['state']}` : sql``} ${query['consumerCode'] ? sql`and consumer_code=${query['consumerCode']}` : sql``}
    ${position ? sql`and (updated_at,id)<(${position.sort}::timestamptz,${position.id}::uuid)` : sql``} order by updated_at desc,id desc limit ${limit + 1}`.execute(
      tx,
    )
  ).rows;
  const hasNextPage = rows.length > limit,
    selected = rows.slice(0, limit),
    last = selected.at(-1);
  return {
    items: selected.map((r) => r.value),
    pageInfo: { hasNextPage, nextCursor: hasNextPage && last ? cursor.encode(last) : null },
  };
}
export async function jobAction(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['JobAction'],
): Promise<Schemas['JobView']> {
  const row = requiredRow(
    (
      await sql<{
        version: string;
        state: string;
        event_id: string;
        consumer_code: string;
      }>`select version,state,event_id,consumer_code from outbox_delivery where id=${id} for update`.execute(
        tx,
      )
    ).rows[0],
  );
  requireVersion(row.version, expected);
  if (row.state !== 'dead_letter') throw new DomainError('InvalidStateTransition');
  if (
    (
      await sql`select id from consumer_receipt where event_id=${row.event_id} and consumer_code=${row.consumer_code}`.execute(
        tx,
      )
    ).rows.length
  )
    throw new DomainError('Conflict');
  if (input.action === 'resolve' && !input.resolutionCode) throw new DomainError('ValidationError');
  await sql`update outbox_delivery set state=${input.action === 'replay' ? 'pending' : 'resolved'},attempts=${input.action === 'replay' ? 0 : sql`attempts`},next_attempt_at=now(),lease_token=null,leased_until=null,version=version+1,updated_at=now(),last_error_code=${input.action === 'resolve' ? input.resolutionCode : 'operator_replay'} where id=${id}`.execute(
    tx,
  );
  await audit(
    tx,
    actor,
    'operations.job.' + input.action,
    'OutboxDelivery',
    id,
    ['state'],
    input.reason,
  );
  return jobView(tx, id);
}
export async function auditView(tx: TransactionContext, id: string): Promise<Schemas['AuditView']> {
  return value(
    tx,
    sql`select jsonb_build_object('id',id,'recordedAt',recorded_at,'actorId',actor_principal_id,'serviceCode',actor_service_code,'realm',realm,'actionCode',action_code,'resourceType',resource_type,'resourceId',resource_id,'changedFields',coalesce(after_diff->'fields','[]'::jsonb),'reason',reason,'requestId',request_id,'operationId',operation_id) value from audit_log where id=${id}`,
  );
}
export async function auditRead(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  purpose: unknown,
): Promise<Schemas['AuditView']> {
  if (typeof purpose !== 'string' || !purpose.trim() || purpose.length > 300)
    throw new DomainError('ValidationError');
  const result = await auditView(tx, id);
  await audit(tx, actor, 'audit.read', 'AuditLog', id, ['access'], purpose);
  return result;
}
export async function auditSearch(
  tx: TransactionContext,
  actor: Actor,
  query: Record<string, unknown>,
  cursor: Cursor,
): Promise<Schemas['AuditViewPage']> {
  const from = typeof query['from'] === 'string' ? new Date(query['from']) : null,
    to = typeof query['to'] === 'string' ? new Date(query['to']) : null,
    purpose = query['purpose'];
  if (
    !from ||
    !to ||
    !Number.isFinite(+from) ||
    !Number.isFinite(+to) ||
    +to < +from ||
    +to - +from > 31 * 86400000 ||
    typeof purpose !== 'string' ||
    !purpose.trim()
  )
    throw new DomainError('ValidationError');
  const pos = cursor.decode(query['cursor']),
    limit = typeof query['limit'] === 'number' ? query['limit'] : 25;
  const rows = (
    await sql<{
      id: string;
      sort: string;
      value: Schemas['AuditView'];
    }>`select id,recorded_at::text sort,jsonb_build_object('id',id,'recordedAt',recorded_at,'actorId',actor_principal_id,'serviceCode',actor_service_code,'realm',realm,'actionCode',action_code,'resourceType',resource_type,'resourceId',resource_id,'changedFields',coalesce(after_diff->'fields','[]'::jsonb),'reason',reason,'requestId',request_id,'operationId',operation_id) value from audit_log where recorded_at>=${from} and recorded_at<=${to}
    ${query['resourceType'] ? sql`and resource_type=${query['resourceType']}` : sql``} ${query['resourceId'] ? sql`and resource_id=${query['resourceId']}` : sql``}
    ${query['actorId'] ? sql`and actor_principal_id=${query['actorId']}` : sql``} ${query['actionCode'] ? sql`and action_code=${query['actionCode']}` : sql``}
    ${query['requestId'] ? sql`and request_id=${query['requestId']}` : sql``} ${pos ? sql`and (recorded_at,id)<(${pos.sort}::timestamptz,${pos.id}::uuid)` : sql``}
    order by recorded_at desc,id desc limit ${limit + 1}`.execute(tx)
  ).rows;
  const hasNextPage = rows.length > limit,
    selected = rows.slice(0, limit),
    last = selected.at(-1);
  const items = selected.map((r) => r.value);
  await audit(tx, actor, 'audit.search', 'AuditQuery', randomUUID(), ['access'], purpose);
  return {
    items,
    pageInfo: { hasNextPage, nextCursor: hasNextPage && last ? cursor.encode(last) : null },
  };
}
