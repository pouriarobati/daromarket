import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError } from '../../foundation/domain-error.js';
import {
  writeTransaction,
  type Database,
  type TransactionContext,
} from '../../foundation/transaction.js';
import type { Schemas } from '../../foundation/records.js';
import { enqueueSms } from '../notification/sms-outbox.js';

const cooldownHours = 6;

type Row = {
  id: string;
  version: string;
  customer_id: string;
  product_id: string;
  sku_id: string;
  product_title: string;
  product_path: string;
  channel: 'sms';
  state: 'active' | 'ready' | 'cancelled';
  contact_hint: string;
  created_at: Date;
  ready_at: Date | null;
};

export function contactHint(phone: string): string {
  const normalized = phone.trim();
  return normalized.length <= 4 ? '••••' : '••••' + normalized.slice(-4);
}

function view(row: Row): Schemas['BackInStockSubscriptionView'] {
  if (row.state === 'cancelled')
    throw new Error('Cancelled back-in-stock subscription is not public');
  return {
    id: row.id,
    version: row.version,
    productId: row.product_id,
    skuId: row.sku_id,
    productTitle: row.product_title,
    productPath: row.product_path,
    channel: row.channel,
    state: row.state,
    contactHint: row.contact_hint,
    createdAt: row.created_at.toISOString(),
    readyAt: row.ready_at?.toISOString() ?? null,
  };
}

async function verifiedPhone(tx: TransactionContext, customerId: string): Promise<string> {
  const row = (
    await sql<{ phone: string }>`
      select p.phone
      from customer_profile p
      join customer_mobile_identity i
        on i.principal_id=p.principal_id and i.normalized_mobile=p.phone
      where p.principal_id=${customerId}
        and p.status='active'
        and p.phone is not null
    `.execute(tx)
  ).rows[0];
  if (!row) throw new DomainError('AuthenticationRequired');
  return row.phone;
}

async function assertUnavailablePublicSku(
  tx: TransactionContext,
  productId: string,
  skuId: string,
): Promise<void> {
  const row = (
    await sql<{ valid: boolean; available: string }>`
      select
        exists(
          select 1
          from product p
          join sku s on s.product_id=p.id and s.id=${skuId} and s.status='enabled'
          join route_claim r on r.product_id=p.id and r.kind='product' and r.status='active'
          where p.id=${productId} and p.active
        ) valid,
        coalesce((
          select sum(a.on_hand-a.reserved)
          from inventory_account a
          join stock_location l on l.id=a.stock_location_id and l.status='active'
          where a.sku_id=${skuId}
        ),0)::text available
    `.execute(tx)
  ).rows[0]!;
  if (!row.valid) throw new DomainError('ResourceNotFound');
  if (BigInt(row.available) > 0n) throw new DomainError('InvalidStateTransition');
}

async function rowById(
  tx: TransactionContext,
  customerId: string,
  id: string,
): Promise<Row | null> {
  return (
    (
      await sql<Row>`
      select s.id,s.version::text,s.customer_id,s.product_id,s.sku_id,p.title product_title,
        r.normalized_path product_path,s.channel,s.state,s.contact_hint,s.created_at,s.ready_at
      from back_in_stock_subscription s
      join product p on p.id=s.product_id
      join route_claim r on r.product_id=p.id and r.kind='product' and r.status='active'
      where s.id=${id} and s.customer_id=${customerId}
    `.execute(tx)
    ).rows[0] ?? null
  );
}

export async function listSubscriptions(
  tx: TransactionContext,
  customerId: string,
): Promise<Schemas['BackInStockSubscriptionPage']> {
  const rows = (
    await sql<Row>`
      select s.id,s.version::text,s.customer_id,s.product_id,s.sku_id,p.title product_title,
        r.normalized_path product_path,s.channel,s.state,s.contact_hint,s.created_at,s.ready_at
      from back_in_stock_subscription s
      join product p on p.id=s.product_id
      join route_claim r on r.product_id=p.id and r.kind='product' and r.status='active'
      where s.customer_id=${customerId} and s.state<>'cancelled'
      order by s.created_at desc,s.id desc
      limit 100
    `.execute(tx)
  ).rows;
  return { items: rows.map(view) };
}

export async function subscribe(
  tx: TransactionContext,
  customerId: string,
  input: Schemas['BackInStockSubscriptionWrite'],
): Promise<Schemas['BackInStockSubscriptionView']> {
  const phone = await verifiedPhone(tx, customerId);
  await assertUnavailablePublicSku(tx, input.productId, input.skuId);

  const existing = (
    await sql<Row>`
      select s.id,s.version::text,s.customer_id,s.product_id,s.sku_id,p.title product_title,
        r.normalized_path product_path,s.channel,s.state,s.contact_hint,s.created_at,s.ready_at
      from back_in_stock_subscription s
      join product p on p.id=s.product_id
      join route_claim r on r.product_id=p.id and r.kind='product' and r.status='active'
      where s.customer_id=${customerId} and s.sku_id=${input.skuId} and s.state='active'
      for update of s
    `.execute(tx)
  ).rows[0];
  if (existing) return view(existing);

  const id = randomUUID();
  await sql`
    insert into back_in_stock_subscription(
      id,customer_id,product_id,sku_id,channel,state,contact_hint
    ) values(
      ${id},${customerId},${input.productId},${input.skuId},'sms','active',${contactHint(phone)}
    )
  `.execute(tx);
  const row = await rowById(tx, customerId, id);
  if (!row) throw new DomainError('ServiceUnavailable');
  return view(row);
}

export async function cancelSubscription(
  tx: TransactionContext,
  customerId: string,
  id: string,
): Promise<void> {
  const row = await rowById(tx, customerId, id);
  if (!row || row.state === 'cancelled') throw new DomainError('ResourceNotFound');
  await sql`
    update back_in_stock_subscription
    set state='cancelled',cancelled_at=now(),ready_at=null,version=version+1,updated_at=now()
    where id=${id} and customer_id=${customerId}
  `.execute(tx);
}

export async function processBackInStockSubscriptions(db: Database): Promise<number> {
  return writeTransaction(db, async (tx) => {
    const rows = (
      await sql<{ id: string }>`
        select s.id
        from back_in_stock_subscription s
        where s.state='active'
          and exists(
            select 1
            from inventory_account a
            join stock_location l on l.id=a.stock_location_id and l.status='active'
            where a.sku_id=s.sku_id
            group by a.sku_id
            having sum(a.on_hand-a.reserved)>0
          )
          and not exists(
            select 1
            from back_in_stock_subscription previous
            where previous.customer_id=s.customer_id
              and previous.sku_id=s.sku_id
              and previous.state='ready'
              and previous.ready_at > now()-(${cooldownHours} * interval '1 hour')
          )
        order by s.updated_at,s.id
        limit 100
        for update of s skip locked
      `.execute(tx)
    ).rows;

    for (const row of rows) {
      await sql`
        update back_in_stock_subscription
        set state='ready',ready_at=now(),version=version+1,updated_at=now()
        where id=${row.id} and state='active'
      `.execute(tx);
      await enqueueSms(tx, 'back_in_stock', 'restock', row.id);
    }
    return rows.length;
  });
}

export const backInStockCooldownHours = cooldownHours;
