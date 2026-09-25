import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { appendEvent, audit, value, type Schemas } from '../../foundation/records.js';
import { DomainError, requiredRow, requireVersion } from '../../foundation/domain-error.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
export async function provisionLocation(tx: TransactionContext): Promise<void> {
  await sql`insert into stock_location(id,code,label,status,created_by_service_code,updated_by_service_code)
    values(${randomUUID()},'primary','Primary logical stock location','active','reference-provisioning','reference-provisioning') on conflict(code) do nothing`.execute(
    tx,
  );
}
export async function availability(
  tx: TransactionContext,
  skuIds: string[],
): Promise<Map<string, 'available' | 'unavailable'>> {
  const rows = skuIds.length
    ? (
        await sql<{
          sku_id: string;
          available: boolean;
        }>`select a.sku_id,bool_or(a.on_hand-a.reserved>0) available from inventory_account a
    join stock_location l on l.id=a.stock_location_id and l.status='active' where a.sku_id in (${sql.join(skuIds)}) group by a.sku_id`.execute(
          tx,
        )
      ).rows
    : [];
  return new Map(rows.map((r) => [r.sku_id, r.available ? 'available' : 'unavailable']));
}
export async function availableQuantities(
  tx: TransactionContext,
  skuIds: string[],
): Promise<Map<string, bigint>> {
  if (!skuIds.length) return new Map();
  const rows = (
    await sql<{ sku_id: string; available: string }>`
      select a.sku_id,coalesce(sum(a.on_hand-a.reserved),0)::text available
      from inventory_account a
      join stock_location l on l.id=a.stock_location_id and l.status='active'
      where a.sku_id in (${sql.join(skuIds)})
      group by a.sku_id
    `.execute(tx)
  ).rows;
  return new Map(rows.map((row) => [row.sku_id, BigInt(row.available)]));
}

export function quantity(input: string, signed = false): bigint {
  if (!(signed ? /^-?(0|[1-9][0-9]{0,18})$/ : /^(0|[1-9][0-9]{0,18})$/).test(input))
    throw new DomainError('ValidationError');
  const n = BigInt(input);
  if (n > 9223372036854775807n || n < -9223372036854775808n)
    throw new DomainError('ValidationError');
  return n;
}
export async function balance(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['InventoryBalance']> {
  return value(
    tx,
    sql`select jsonb_build_object('id',id,'version',version::text,'skuId',sku_id,'stockLocationId',stock_location_id,
    'onHand',on_hand::text,'reserved',reserved::text,'available',(on_hand-reserved)::text,'quantityUnit','each','evaluatedAt',now()) as value from inventory_account where id=${id}`,
  );
}
export async function inventoryForSku(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['InventoryBalancePage']> {
  const ids = (
    await sql<{ id: string }>`select id from inventory_account where sku_id=${id}`.execute(tx)
  ).rows;
  return {
    items: await Promise.all(ids.map((row) => balance(tx, row.id))),
    pageInfo: { nextCursor: null, hasNextPage: false },
  };
}
export async function locations(tx: TransactionContext): Promise<Schemas['StockLocationViewPage']> {
  const items = await value<Schemas['StockLocationView'][]>(
    tx,
    sql`select coalesce(jsonb_agg(jsonb_build_object('id',id,'version',version::text,'code',code,'label',label,'status',status) order by code),'[]'::jsonb) as value from stock_location where status='active'`,
  );
  return { items, pageInfo: { nextCursor: null, hasNextPage: false } };
}
async function movement(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  before: bigint,
  reserved: bigint,
  after: bigint,
  reasonCode: string,
  reason: string,
  source: string | null,
  version: string,
): Promise<void> {
  const movementId = randomUUID();
  await sql`insert into inventory_movement(id,account_id,operation_id,cause_line_id,reason_code,reason,actor_principal_id,source_reference,request_id,
    on_hand_delta,reserved_delta,before_on_hand,before_reserved,after_on_hand,after_reserved)
    values(${movementId},${id},${actor.operationId},${movementId},${reasonCode},${reason},${actor.principalId},${source},${actor.requestId},
    ${(after - before).toString()},0,${before.toString()},${reserved.toString()},${after.toString()},${reserved.toString()})`.execute(
    tx,
  );
  await audit(
    tx,
    actor,
    'inventory.adjust',
    'InventoryAccount',
    id,
    ['on_hand', 'movement'],
    reason,
  );
  await appendEvent(tx, actor, 'inventory.account.adjusted.v1', 'InventoryAccount', id, version, {
    accountId: id,
    accountVersion: version,
    operationId: actor.operationId,
    movementIds: [movementId],
  });
}
export async function createAccount(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['InventoryAccountCreate'],
): Promise<Schemas['InventoryBalance']> {
  requiredRow(
    (
      await sql<{
        id: string;
      }>`select id from stock_location where id=${input.stockLocationId} and status='active' for share`.execute(
        tx,
      )
    ).rows[0],
  );
  const initial = quantity(input.initialOnHand);
  const id = randomUUID();
  await sql`insert into inventory_account(id,sku_id,stock_location_id,on_hand,reserved) values(${id},${input.skuId},${input.stockLocationId},${initial.toString()},0)`.execute(
    tx,
  );
  await movement(tx, actor, id, 0n, 0n, initial, 'opening', input.reason, null, '1');
  return balance(tx, id);
}
export async function adjustStock(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['InventoryAdjust'],
): Promise<Schemas['InventoryBalance']> {
  const row = requiredRow(
    (
      await sql<{
        on_hand: string;
        reserved: string;
        version: string;
      }>`select on_hand,reserved,version from inventory_account where id=${id} for update`.execute(
        tx,
      )
    ).rows[0],
  );
  requireVersion(row.version, expected);
  const delta = quantity(input.onHandDelta, true);
  if (delta === 0n) throw new DomainError('ValidationError');
  const before = BigInt(row.on_hand),
    reserved = BigInt(row.reserved),
    after = before + delta;
  if (after < reserved) throw new DomainError('InventoryUnavailable');
  quantity(after.toString());
  const version = (BigInt(row.version) + 1n).toString();
  await sql`update inventory_account set on_hand=${after.toString()},version=${version},updated_at=now() where id=${id}`.execute(
    tx,
  );
  await movement(
    tx,
    actor,
    id,
    before,
    reserved,
    after,
    input.reasonCode,
    input.reason,
    input.sourceReference ?? null,
    version,
  );
  return balance(tx, id);
}
export async function movements(
  tx: TransactionContext,
  id: string,
  query: Record<string, unknown>,
  cursor: ReturnType<typeof import('../../foundation/cursor.js').cursorCodec>,
): Promise<Schemas['InventoryMovementPage']> {
  const position = cursor.decode(query['cursor']),
    limit = typeof query['limit'] === 'number' ? query['limit'] : 25;
  const items = await value<Schemas['InventoryMovement'][]>(
    tx,
    sql`select coalesce(jsonb_agg(v order by t desc,i desc),'[]'::jsonb) as value from
    (select recorded_at t,id i,jsonb_build_object('id',id,'accountId',account_id,'recordedAt',recorded_at,'occurredAt',occurred_at,
    'operationId',operation_id,'reasonCode',reason_code,'reason',reason,'onHandDelta',on_hand_delta::text,'reservedDelta',reserved_delta::text,
    'beforeOnHand',before_on_hand::text,'beforeReserved',before_reserved::text,'afterOnHand',after_on_hand::text,'afterReserved',after_reserved::text,
    'actorId',actor_principal_id,'actorServiceCode',actor_service_code,'sourceReference',source_reference) v from inventory_movement where account_id=${id} ${position ? sql`and (recorded_at,id)<(${position.sort}::timestamptz,${position.id}::uuid)` : sql``} order by recorded_at desc,id desc limit ${limit + 1}) m`,
  );
  const selected = items.slice(0, limit),
    last = selected.at(-1),
    hasNextPage = items.length > limit;
  return {
    items: selected,
    pageInfo: {
      nextCursor:
        hasNextPage && last ? cursor.encode({ id: last.id, sort: last.recordedAt }) : null,
      hasNextPage,
    },
  };
}

export async function ledger(
  tx: TransactionContext,
  query: Record<string, unknown>,
  cursor: ReturnType<typeof import('../../foundation/cursor.js').cursorCodec>,
): Promise<Schemas['InventoryLedgerPage']> {
  const position = cursor.decode(query['cursor']);
  const limit = typeof query['limit'] === 'number' ? Math.min(query['limit'], 100) : 25;
  const q = typeof query['q'] === 'string' ? query['q'].trim() : '';
  const reason = typeof query['reason'] === 'string' ? query['reason'] : '';
  const items = (
    await sql<{
      id: string;
      recorded_at: string;
      account_id: string;
      sku_id: string;
      sku_code: string;
      product_id: string;
      product_title: string;
      location_code: string;
      location_label: string;
      reason_code: string;
      reason: string;
      on_hand_delta: string;
      before_on_hand: string;
      after_on_hand: string;
      actor_id: string | null;
      actor_service_code: string | null;
      source_reference: string | null;
      operation_id: string;
    }>`select m.id,m.recorded_at,m.account_id,a.sku_id,s.code sku_code,s.product_id,p.title product_title,
      l.code location_code,l.label location_label,m.reason_code,m.reason,m.on_hand_delta::text,
      m.before_on_hand::text,m.after_on_hand::text,m.actor_principal_id actor_id,m.actor_service_code,m.source_reference,m.operation_id
      from inventory_movement m
      join inventory_account a on a.id=m.account_id
      join sku s on s.id=a.sku_id
      join product p on p.id=s.product_id
      join stock_location l on l.id=a.stock_location_id
      where (${q}='' or p.title ilike '%' || ${q} || '%'
        or s.code ilike '%' || ${q} || '%'
        or l.code ilike '%' || ${q} || '%'
        or l.label ilike '%' || ${q} || '%'
        or m.reason ilike '%' || ${q} || '%'
        or coalesce(m.source_reference,'') ilike '%' || ${q} || '%')
        and (${reason}='' or m.reason_code=${reason})
        ${
          position
            ? sql`and (m.recorded_at,m.id)<(${position.sort}::timestamptz,${position.id}::uuid)`
            : sql``
        }
      order by m.recorded_at desc,m.id desc limit ${limit + 1}`.execute(tx)
  ).rows;
  const selected = items.slice(0, limit);
  const last = selected.at(-1);
  const hasNextPage = items.length > limit;
  const totals = (
    await sql<{ accounts: number; on_hand: string; reserved: string; available: string }>`
      select count(*)::int accounts,
      coalesce(sum(on_hand),0)::text on_hand,
      coalesce(sum(reserved),0)::text reserved,
      coalesce(sum(on_hand-reserved),0)::text available
      from inventory_account`.execute(tx)
  ).rows[0] ?? { accounts: 0, on_hand: '0', reserved: '0', available: '0' };
  return {
    items: selected.map((row) => ({
      id: row.id,
      recordedAt: new Date(row.recorded_at).toISOString(),
      accountId: row.account_id,
      skuId: row.sku_id,
      skuCode: row.sku_code,
      productId: row.product_id,
      productTitle: row.product_title,
      locationCode: row.location_code,
      locationLabel: row.location_label,
      reasonCode: row.reason_code as
        | 'opening'
        | 'manual_count'
        | 'correction'
        | 'reservation_hold'
        | 'reservation_release'
        | 'reservation_commit'
        | 'refund_restore',
      reason: row.reason,
      onHandDelta: row.on_hand_delta,
      beforeOnHand: row.before_on_hand,
      afterOnHand: row.after_on_hand,
      actorId: row.actor_id,
      actorServiceCode: row.actor_service_code,
      sourceReference: row.source_reference,
      operationId: row.operation_id,
    })),
    movementCount: selected.length,
    accountCount: totals.accounts,
    totalOnHand: totals.on_hand,
    totalReserved: totals.reserved,
    totalAvailable: totals.available,
    pageInfo: {
      nextCursor:
        hasNextPage && last
          ? cursor.encode({ id: last.id, sort: new Date(last.recorded_at).toISOString() })
          : null,
      hasNextPage,
    },
  };
}
