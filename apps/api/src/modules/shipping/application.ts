import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError, requireVersion } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import * as checkout from '../checkout/application.js';

type RuleRow = {
  rate_id: string;
  zone_id: string;
  zone_name: string;
  province: string;
  city: string | null;
  method_id: string;
  method_code: string;
  method_name: string;
  tracking_enabled: boolean;
  eta_min_days: number;
  eta_max_days: number;
  amount_irr: string;
  free_over_irr: string | null;
  status: 'active' | 'inactive';
};

function ruleView(row: RuleRow): Schemas['ShippingRuleView'] {
  return {
    rateId: row.rate_id,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    province: row.province,
    city: row.city,
    methodId: row.method_id,
    methodCode: row.method_code,
    methodName: row.method_name,
    trackingEnabled: row.tracking_enabled,
    etaMinDays: row.eta_min_days,
    etaMaxDays: row.eta_max_days,
    amountIrr: String(row.amount_irr),
    freeOverIrr: row.free_over_irr === null ? null : String(row.free_over_irr),
    status: row.status,
  };
}

export async function listRules(tx: TransactionContext): Promise<Schemas['ShippingRulePage']> {
  const rows = (
    await sql<RuleRow>`
      select r.id rate_id,z.id zone_id,z.name zone_name,l.province,l.city,
        m.id method_id,m.code method_code,m.name method_name,m.tracking_enabled,
        m.eta_min_days,m.eta_max_days,r.amount_irr::text,r.free_over_irr::text,r.status
      from shipping_rate r
      join shipping_zone z on z.id=r.zone_id
      join shipping_method m on m.id=r.method_id
      join shipping_zone_location l on l.zone_id=z.id
      order by z.name,m.name,l.province,l.city nulls first
    `.execute(tx)
  ).rows;
  return { items: rows.map(ruleView) };
}
export async function upsertRule(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['ShippingRuleWrite'],
): Promise<Schemas['ShippingRuleView']> {
  const zoneName = input.zoneName.trim();
  const province = input.province.trim();
  const city = input.city?.trim() || null;
  const methodCode = input.methodCode.trim().toLowerCase();
  const methodName = input.methodName.trim();
  if (!zoneName || !province || !methodName || !/^[a-z0-9][a-z0-9_-]{1,63}$/.test(methodCode))
    throw new DomainError('ValidationError');
  if (input.etaMaxDays < input.etaMinDays) throw new DomainError('ValidationError');

  let zoneId = (
    await sql<{
      id: string;
    }>`select id from shipping_zone where name=${zoneName} for update`.execute(tx)
  ).rows[0]?.id;
  if (!zoneId) {
    zoneId = randomUUID();
    await sql`insert into shipping_zone(id,name) values(${zoneId},${zoneName})`.execute(tx);
  }
  await sql`
    insert into shipping_zone_location(id,zone_id,province,city)
    values(${randomUUID()},${zoneId},${province},${city})
    on conflict do nothing
  `.execute(tx);
  let methodId = (
    await sql<{
      id: string;
    }>`select id from shipping_method where code=${methodCode} for update`.execute(tx)
  ).rows[0]?.id;
  if (!methodId) {
    methodId = randomUUID();
    await sql`
      insert into shipping_method(
        id,code,name,tracking_enabled,eta_min_days,eta_max_days
      ) values(
        ${methodId},${methodCode},${methodName},${input.trackingEnabled},
        ${input.etaMinDays},${input.etaMaxDays}
      )
    `.execute(tx);
  } else {
    await sql`
      update shipping_method
      set name=${methodName},tracking_enabled=${input.trackingEnabled},
        eta_min_days=${input.etaMinDays},eta_max_days=${input.etaMaxDays},
        status='active',updated_at=now()
      where id=${methodId}
    `.execute(tx);
  }

  const rateId = (
    await sql<{ id: string }>`
      insert into shipping_rate(
        id,zone_id,method_id,amount_irr,free_over_irr,status
      ) values(
        ${randomUUID()},${zoneId},${methodId},${input.amountIrr},
        ${input.freeOverIrr},${input.status}
      )
      on conflict(zone_id,method_id) do update
      set amount_irr=excluded.amount_irr,free_over_irr=excluded.free_over_irr,
        status=excluded.status,updated_at=now()
      returning id
    `.execute(tx)
  ).rows[0]!.id;

  await audit(
    tx,
    actor,
    'shipping.rule.upsert',
    'ShippingRate',
    rateId,
    ['rule'],
    'Shipping config',
  );
  const rule = (await listRules(tx)).items.find(
    (item) => item.rateId === rateId && item.province === province && item.city === city,
  );
  if (!rule) throw new DomainError('ResourceNotFound');
  return rule;
}

type OptionRow = {
  rate_id: string;
  method_id: string;
  method_code: string;
  method_name: string;
  tracking_enabled: boolean;
  eta_min_days: number;
  eta_max_days: number;
  amount_irr: string;
  free_over_irr: string | null;
};
async function optionRows(
  tx: TransactionContext,
  province: string,
  city: string,
): Promise<OptionRow[]> {
  return (
    await sql<OptionRow>`
      select distinct on (r.id)
        r.id rate_id,m.id method_id,m.code method_code,m.name method_name,
        m.tracking_enabled,m.eta_min_days,m.eta_max_days,
        r.amount_irr::text,r.free_over_irr::text
      from shipping_rate r
      join shipping_zone z on z.id=r.zone_id
      join shipping_method m on m.id=r.method_id
      join shipping_zone_location l on l.zone_id=z.id
      where z.status='active' and m.status='active' and r.status='active'
        and l.province=${province}
        and (l.city is null or l.city=${city})
        and (r.valid_from is null or r.valid_from<=now())
        and (r.valid_to is null or r.valid_to>now())
      order by r.id,(l.city is not null) desc
    `.execute(tx)
  ).rows;
}

function optionView(row: OptionRow, subtotalIrr: string): Schemas['ShippingOptionView'] {
  const subtotal = BigInt(subtotalIrr);
  const freeOver = row.free_over_irr === null ? null : BigInt(row.free_over_irr);
  const amount = freeOver !== null && subtotal >= freeOver ? 0n : BigInt(row.amount_irr);
  return {
    rateId: row.rate_id,
    methodId: row.method_id,
    code: row.method_code,
    name: row.method_name,
    trackingEnabled: row.tracking_enabled,
    etaMinDays: row.eta_min_days,
    etaMaxDays: row.eta_max_days,
    amountIrr: amount.toString(),
    freeOverIrr: row.free_over_irr === null ? null : String(row.free_over_irr),
  };
}

export async function listOptions(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  attemptId: string,
): Promise<Schemas['ShippingOptionPage']> {
  const attempt = await checkout.getCheckout(tx, key, token, attemptId);
  const rows = await optionRows(tx, attempt.address.province, attempt.address.city);
  return { items: rows.map((row) => optionView(row, attempt.quote.subtotalIrr)) };
}

export async function selectOption(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  attemptId: string,
  expected: string | undefined,
  rateId: string,
  taxBps: number,
): Promise<Schemas['ShippingSelectionResult']> {
  const attempt = await checkout.getCheckout(tx, key, token, attemptId);
  requireVersion(attempt.version, expected);
  if (attempt.state !== 'open') throw new DomainError('Conflict', { reasonCode: 'CheckoutClosed' });

  const row = (await optionRows(tx, attempt.address.province, attempt.address.city)).find(
    (item) => item.rate_id === rateId,
  );
  if (!row) throw new DomainError('ResourceNotFound');
  const option = optionView(row, attempt.quote.subtotalIrr);
  const taxable = BigInt(attempt.quote.subtotalIrr) - BigInt(attempt.quote.discountIrr);
  const tax = ((taxable < 0n ? 0n : taxable) * BigInt(taxBps) + 5_000n) / 10_000n;
  const resolved = await checkout.resolveCheckoutDelivery(
    tx,
    attemptId,
    option.amountIrr,
    tax.toString(),
    {
      rateId: row.rate_id,
      methodId: row.method_id,
      methodCode: row.method_code,
      methodName: row.method_name,
      etaMinDays: row.eta_min_days,
      etaMaxDays: row.eta_max_days,
    },
  );
  return {
    option,
    quoteId: resolved.quoteId,
    attemptVersion: resolved.attemptVersion,
    totalIrr: resolved.totalIrr,
  };
}
type ShipmentRow = {
  id: string;
  version: string;
  status: Schemas['ShipmentView']['status'];
  method_code: string;
  method_name: string;
  tracking_code: string | null;
  carrier_reference: string | null;
  shipped_at: Date | null;
  delivered_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

function shipmentView(row: ShipmentRow): Schemas['ShipmentView'] {
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    methodCode: row.method_code,
    methodName: row.method_name,
    trackingCode: row.tracking_code,
    carrierReference: row.carrier_reference,
    shippedAt: row.shipped_at?.toISOString() ?? null,
    deliveredAt: row.delivered_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function findShipment(
  tx: TransactionContext,
  orderId: string,
): Promise<Schemas['ShipmentView'] | null> {
  const row = (
    await sql<ShipmentRow>`
      select id,version::text,status,method_code,method_name,tracking_code,carrier_reference,
        shipped_at,delivered_at,created_at,updated_at
      from shipment where order_id=${orderId}
    `.execute(tx)
  ).rows[0];
  return row ? shipmentView(row) : null;
}

export async function getShipment(
  tx: TransactionContext,
  orderId: string,
): Promise<Schemas['ShipmentView']> {
  const shipment = await findShipment(tx, orderId);
  if (!shipment) throw new DomainError('ResourceNotFound');
  return shipment;
}

export async function updateShipment(
  tx: TransactionContext,
  actor: Actor,
  orderId: string,
  expected: string | undefined,
  input: Schemas['ShipmentPatch'],
): Promise<Schemas['ShipmentView']> {
  const current = await getShipment(tx, orderId);
  requireVersion(current.version, expected);
  const allowed: Record<
    Schemas['ShipmentView']['status'],
    readonly Schemas['ShipmentView']['status'][]
  > = {
    pending: ['ready', 'cancelled', 'failed'],
    ready: ['shipped', 'cancelled', 'failed'],
    shipped: ['delivered', 'failed'],
    delivered: [],
    failed: ['ready', 'cancelled'],
    cancelled: [],
  };
  if (input.status !== current.status && !allowed[current.status].includes(input.status))
    throw new DomainError('InvalidStateTransition');
  const next = (
    await sql<ShipmentRow>`
      update shipment
      set status=${input.status},
        tracking_code=${input.trackingCode?.trim() || null},
        carrier_reference=${input.carrierReference?.trim() || null},
        shipped_at=case when ${input.status}='shipped' then coalesce(shipped_at,now()) else shipped_at end,
        delivered_at=case when ${input.status}='delivered' then coalesce(delivered_at,now()) else delivered_at end,
        version=version+1,updated_at=now()
      where order_id=${orderId}
      returning id,version::text,status,method_code,method_name,tracking_code,carrier_reference,
        shipped_at,delivered_at,created_at,updated_at
    `.execute(tx)
  ).rows[0]!;
  if (input.status !== current.status)
    await sql`
      insert into shipment_event(id,shipment_id,from_status,to_status,reason)
      values(${randomUUID()},${next.id},${current.status},${input.status},${input.reason})
    `.execute(tx);
  await audit(tx, actor, 'shipment.update', 'Shipment', next.id, ['shipment'], input.reason);
  return shipmentView(next);
}
