import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import { DomainError } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import type { CursorPosition } from '../../foundation/cursor.js';

type CustomerRow = {
  principal_id: string;
  version: string;
  display_name: string | null;
  phone: string | null;
  email: string | null;
  status: 'active' | 'blocked';
  marketing_consent: boolean;
  created_at: Date;
  updated_at: Date;
};

function contactHint(phone: string | null, email: string | null) {
  if (phone) return phone.length <= 4 ? '••••' : '••••' + phone.slice(-4);
  if (email) {
    const [local, domain] = email.split('@');
    if (!domain) return '••••';
    return (local?.slice(0, 1) || '•') + '•••@' + domain;
  }
  return null;
}

function summary(row: CustomerRow): Schemas['CustomerSummaryAdmin'] {
  return {
    id: row.principal_id,
    version: String(row.version),
    displayName: row.display_name,
    contactHint: contactHint(row.phone, row.email),
    status: row.status,
    marketingConsent: row.marketing_consent,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export type CustomerListResult = {
  items: Schemas['CustomerSummaryAdmin'][];
  hasNextPage: boolean;
  nextPosition: CursorPosition | null;
};

export async function listCustomers(
  tx: TransactionContext,
  query: Record<string, unknown>,
  piiAllowed: boolean,
  position: CursorPosition | null,
): Promise<CustomerListResult> {
  const limit = typeof query['limit'] === 'number' ? Math.min(query['limit'], 100) : 25;
  const q = typeof query['q'] === 'string' ? query['q'].trim() : '';
  const status = typeof query['status'] === 'string' ? query['status'] : '';
  const rows = (
    await sql<CustomerRow>`
      select principal_id,version::text,display_name,phone,email,status,marketing_consent,created_at,updated_at
      from customer_profile
      where (${q}='' or coalesce(display_name,'') ilike '%' || ${q} || '%'
        or (${piiAllowed} and (
          coalesce(phone,'') ilike '%' || ${q} || '%'
          or coalesce(email,'') ilike '%' || ${q} || '%'
        )))
        and (${status}='' or status=${status})
        ${
          position
            ? sql`and (created_at,principal_id)<(${new Date(position.sort)}::timestamptz,${position.id}::uuid)`
            : sql``
        }
      order by created_at desc,principal_id desc
      limit ${limit + 1}
    `.execute(tx)
  ).rows;
  const hasNextPage = rows.length > limit;
  const visible = rows.slice(0, limit);
  const last = visible.at(-1);
  return {
    items: visible.map(summary),
    hasNextPage,
    nextPosition:
      hasNextPage && last ? { id: last.principal_id, sort: last.created_at.toISOString() } : null,
  };
}

export async function getCustomer360(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  piiAllowed: boolean,
): Promise<Schemas['Customer360Admin']> {
  const row = (
    await sql<CustomerRow>`
      select principal_id,version::text,display_name,phone,email,status,marketing_consent,created_at,updated_at
      from customer_profile where principal_id=${id}
    `.execute(tx)
  ).rows[0];
  if (!row) throw new DomainError('ResourceNotFound');

  const metrics = (
    await sql<{
      order_count: string;
      lifetime_spend_irr: string;
      last_order_at: Date | null;
    }>`
      select count(*)::text as order_count,
        coalesce(sum(case when status<>'cancelled' then total_irr else 0 end),0)::text as lifetime_spend_irr,
        max(created_at) as last_order_at
      from commerce_order where customer_id=${id}
    `.execute(tx)
  ).rows[0]!;

  const orders = (
    await sql<{
      id: string;
      order_number: string;
      status: Schemas['CustomerOrderSummary']['status'];
      payment_status: Schemas['CustomerOrderSummary']['paymentStatus'];
      total_irr: string;
      created_at: Date;
    }>`
      select id,order_number,status,payment_status,total_irr::text,created_at
      from commerce_order where customer_id=${id}
      order by created_at desc,id desc limit 50
    `.execute(tx)
  ).rows.map((order) => ({
    id: order.id,
    orderNumber: order.order_number,
    status: order.status,
    paymentStatus: order.payment_status,
    totalIrr: String(order.total_irr),
    createdAt: order.created_at.toISOString(),
  }));

  const notes = (
    await sql<{ id: string; body: string; created_at: Date }>`
      select id,body,created_at from customer_note
      where customer_id=${id} order by created_at desc,id desc limit 100
    `.execute(tx)
  ).rows.map((note) => ({
    id: note.id,
    body: note.body,
    createdAt: note.created_at.toISOString(),
  }));

  if (piiAllowed)
    await audit(
      tx,
      actor,
      'customer.pii.view',
      'Customer',
      id,
      ['phone', 'email'],
      'Customer 360 view',
    );

  return {
    ...summary(row),
    phone: piiAllowed ? row.phone : null,
    email: piiAllowed ? row.email : null,
    orderCount: Number(metrics.order_count),
    lifetimeSpendIrr: String(metrics.lifetime_spend_irr),
    lastOrderAt: metrics.last_order_at?.toISOString() ?? null,
    orders,
    notes,
  };
}

export async function addCustomerNote(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  input: Schemas['CustomerNoteWrite'],
): Promise<Schemas['CustomerNoteAdmin']> {
  const exists = (
    await sql<{ value: boolean }>`
      select exists(select 1 from customer_profile where principal_id=${id}) as value
    `.execute(tx)
  ).rows[0]?.value;
  if (!exists) throw new DomainError('ResourceNotFound');
  const noteId = randomUUID();
  const row = (
    await sql<{ id: string; body: string; created_at: Date }>`
      insert into customer_note(id,customer_id,body,actor_principal_id,actor_service_code)
      values(${noteId},${id},${input.body},${actor.principalId},${actor.serviceCode})
      returning id,body,created_at
    `.execute(tx)
  ).rows[0]!;
  await audit(tx, actor, 'customer.note.add', 'Customer', id, ['note'], null);
  return { id: row.id, body: row.body, createdAt: row.created_at.toISOString() };
}
