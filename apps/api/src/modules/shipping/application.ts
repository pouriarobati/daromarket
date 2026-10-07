import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError, requireVersion } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import * as checkout from '../checkout/application.js';
import { mediaViews } from '../media/application.js';

type RuleRow = {
  rate_id: string;
  zone_id: string;
  zone_name: string;
  province: string;
  city: string | null;
  method_id: string;
  method_code: string;
  method_name: string;
  method_description: string | null;
  method_icon_media_asset_id: string | null;
  method_sort_order: number;
  tracking_enabled: boolean;
  eta_min_days: number;
  eta_max_days: number;
  amount_irr: string;
  free_over_irr: string | null;
  status: 'active' | 'inactive';
};
function ruleView(row: RuleRow, icon: Schemas['MediaView'] | null): Schemas['ShippingRuleView'] {
  return {
    rateId: row.rate_id,
    zoneId: row.zone_id,
    zoneName: row.zone_name,
    province: row.province,
    city: row.city,
    methodId: row.method_id,
    methodCode: row.method_code,
    methodName: row.method_name,
    methodDescription: row.method_description,
    methodIconMediaAssetId: row.method_icon_media_asset_id,
    methodIcon: icon,
    sortOrder: row.method_sort_order,
    trackingEnabled: row.tracking_enabled,
    etaMinDays: row.eta_min_days,
    etaMaxDays: row.eta_max_days,
    amountIrr: String(row.amount_irr),
    freeOverIrr: row.free_over_irr === null ? null : String(row.free_over_irr),
    status: row.status,
  };
}
async function mediaReady(tx: TransactionContext, id: string): Promise<boolean> {
  return (
    await sql<{
      ready: boolean;
    }>`select exists(select 1 from media_asset where id=${id} and state='ready') ready`.execute(tx)
  ).rows[0]!.ready;
}
async function replaceMethodIconHold(
  tx: TransactionContext,
  methodId: string,
  before: string | null,
  after: string | null,
): Promise<void> {
  if (before === after) return;
  if (before)
    await sql`delete from media_retention_hold where asset_id=${before} and owner_type='shipping_method' and owner_id=${methodId}`.execute(
      tx,
    );
  if (after)
    await sql`insert into media_retention_hold(id,asset_id,owner_type,owner_id,reason_code)
    values(${randomUUID()},${after},'shipping_method',${methodId},'shipping.method.icon')
    on conflict(asset_id,owner_type,owner_id) do nothing`.execute(tx);
}
export async function listRules(
  tx: TransactionContext,
  origin: string,
): Promise<Schemas['ShippingRulePage']> {
  const rows = (
    await sql<RuleRow>`
    select r.id rate_id,z.id zone_id,z.name zone_name,l.province,l.city,
      m.id method_id,m.code method_code,m.name method_name,m.description method_description,
      m.icon_media_asset_id method_icon_media_asset_id,m.sort_order method_sort_order,
      m.tracking_enabled,m.eta_min_days,m.eta_max_days,r.amount_irr::text,r.free_over_irr::text,r.status
    from shipping_rate r join shipping_zone z on z.id=r.zone_id join shipping_method m on m.id=r.method_id
      join shipping_zone_location l on l.zone_id=z.id
    order by m.sort_order,z.name,m.name,l.province,l.city nulls first`.execute(tx)
  ).rows;
  const icons = await mediaViews(
    tx,
    [
      ...new Set(
        rows.flatMap((r) => (r.method_icon_media_asset_id ? [r.method_icon_media_asset_id] : [])),
      ),
    ],
    origin,
  );
  return {
    items: rows.map((r) =>
      ruleView(
        r,
        r.method_icon_media_asset_id ? (icons.get(r.method_icon_media_asset_id) ?? null) : null,
      ),
    ),
  };
}

export async function upsertRule(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['ShippingRuleWrite'],
  origin: string,
): Promise<Schemas['ShippingRuleView']> {
  const zoneName = input.zoneName.trim(),
    province = input.province.trim(),
    city = input.city?.trim() || null;
  const methodCode = input.methodCode.trim().toLowerCase(),
    methodName = input.methodName.trim();
  const requestedDescription =
    input.methodDescription === undefined ? undefined : input.methodDescription?.trim() || null;
  if (!zoneName || !province || !methodName || !/^[a-z0-9][a-z0-9_-]{1,63}$/.test(methodCode))
    throw new DomainError('ValidationError');
  if (requestedDescription && requestedDescription.length > 1000)
    throw new DomainError('ValidationError');
  if (input.etaMaxDays < input.etaMinDays) throw new DomainError('ValidationError');
  if (
    input.sortOrder !== undefined &&
    (!Number.isInteger(input.sortOrder) || input.sortOrder < 0 || input.sortOrder > 10000)
  )
    throw new DomainError('ValidationError');
  let zoneId = (
    await sql<{
      id: string;
    }>`select id from shipping_zone where name=${zoneName} for update`.execute(tx)
  ).rows[0]?.id;
  if (!zoneId) {
    zoneId = randomUUID();
    await sql`insert into shipping_zone(id,name) values(${zoneId},${zoneName})`.execute(tx);
  }
  await sql`insert into shipping_zone_location(id,zone_id,province,city) values(${randomUUID()},${zoneId},${province},${city}) on conflict do nothing`.execute(
    tx,
  );
  const existing = (
    await sql<{
      id: string;
      description: string | null;
      icon_media_asset_id: string | null;
      sort_order: number;
    }>`
    select id,description,icon_media_asset_id,sort_order from shipping_method where code=${methodCode} for update`.execute(
      tx,
    )
  ).rows[0];
  let methodId = existing?.id;
  const previousIcon = existing?.icon_media_asset_id ?? null;
  const nextIcon =
    input.methodIconMediaAssetId === undefined ? previousIcon : input.methodIconMediaAssetId;
  const nextDescription =
    requestedDescription === undefined ? (existing?.description ?? null) : requestedDescription;
  const nextSortOrder = input.sortOrder ?? existing?.sort_order ?? 0;
  if (nextIcon && !(await mediaReady(tx, nextIcon))) throw new DomainError('MediaNotReady');
  if (!methodId) {
    methodId = randomUUID();
    await sql`insert into shipping_method(id,code,name,description,icon_media_asset_id,sort_order,tracking_enabled,eta_min_days,eta_max_days)
      values(${methodId},${methodCode},${methodName},${nextDescription},${nextIcon},${nextSortOrder},${input.trackingEnabled},${input.etaMinDays},${input.etaMaxDays})`.execute(
      tx,
    );
  } else {
    await sql`update shipping_method set name=${methodName},description=${nextDescription},icon_media_asset_id=${nextIcon},sort_order=${nextSortOrder},
      tracking_enabled=${input.trackingEnabled},eta_min_days=${input.etaMinDays},eta_max_days=${input.etaMaxDays},status='active',updated_at=now() where id=${methodId}`.execute(
      tx,
    );
  }
  await replaceMethodIconHold(tx, methodId, previousIcon, nextIcon);
  const rateId = (
    await sql<{
      id: string;
    }>`insert into shipping_rate(id,zone_id,method_id,amount_irr,free_over_irr,status)
    values(${randomUUID()},${zoneId},${methodId},${input.amountIrr},${input.freeOverIrr},${input.status})
    on conflict(zone_id,method_id) do update set amount_irr=excluded.amount_irr,free_over_irr=excluded.free_over_irr,status=excluded.status,updated_at=now()
    returning id`.execute(tx)
  ).rows[0]!.id;
  await audit(
    tx,
    actor,
    'shipping.rule.upsert',
    'ShippingRate',
    rateId,
    ['rule', 'method.presentation'],
    'Shipping config',
  );
  const rule = (await listRules(tx, origin)).items.find(
    (i) => i.rateId === rateId && i.province === province && i.city === city,
  );
  if (!rule) throw new DomainError('ResourceNotFound');
  return rule;
}

type OptionRow = {
  rate_id: string;
  method_id: string;
  method_code: string;
  method_name: string;
  method_description: string | null;
  method_icon_media_asset_id: string | null;
  method_sort_order: number;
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
    await sql<OptionRow>`select rate_id,method_id,method_code,method_name,method_description,method_icon_media_asset_id,
    method_sort_order,tracking_enabled,eta_min_days,eta_max_days,amount_irr,free_over_irr from (
      select distinct on (r.id) r.id rate_id,m.id method_id,m.code method_code,m.name method_name,m.description method_description,
        m.icon_media_asset_id method_icon_media_asset_id,m.sort_order method_sort_order,m.tracking_enabled,m.eta_min_days,m.eta_max_days,
        r.amount_irr::text amount_irr,r.free_over_irr::text free_over_irr
      from shipping_rate r join shipping_zone z on z.id=r.zone_id join shipping_method m on m.id=r.method_id
        join shipping_zone_location l on l.zone_id=z.id
      where z.status='active' and m.status='active' and r.status='active' and l.province=${province} and (l.city is null or l.city=${city})
        and (r.valid_from is null or r.valid_from<=now()) and (r.valid_to is null or r.valid_to>now())
      order by r.id,(l.city is not null) desc
    ) eligible order by method_sort_order,method_name,rate_id
    limit 100`.execute(tx)
  ).rows;
}
function optionView(
  row: OptionRow,
  subtotalIrr: string,
  icon: Schemas['MediaView'] | null,
): Schemas['ShippingOptionView'] {
  const subtotal = BigInt(subtotalIrr),
    freeOver = row.free_over_irr === null ? null : BigInt(row.free_over_irr);
  const amount = freeOver !== null && subtotal >= freeOver ? 0n : BigInt(row.amount_irr);
  return {
    rateId: row.rate_id,
    methodId: row.method_id,
    code: row.method_code,
    name: row.method_name,
    description: row.method_description,
    icon,
    sortOrder: row.method_sort_order,
    trackingEnabled: row.tracking_enabled,
    etaMinDays: row.eta_min_days,
    etaMaxDays: row.eta_max_days,
    amountIrr: amount.toString(),
    freeOverIrr: row.free_over_irr === null ? null : String(row.free_over_irr),
  };
}
async function optionMedia(
  tx: TransactionContext,
  rows: OptionRow[],
  origin: string,
): Promise<Map<string, Schemas['MediaView']>> {
  return mediaViews(
    tx,
    [
      ...new Set(
        rows.flatMap((r) => (r.method_icon_media_asset_id ? [r.method_icon_media_asset_id] : [])),
      ),
    ],
    origin,
  );
}
export async function listOptions(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  attemptId: string,
  origin: string,
): Promise<Schemas['ShippingOptionPage']> {
  const attempt = await checkout.getCheckout(tx, key, token, attemptId),
    rows = await optionRows(tx, attempt.address.province, attempt.address.city),
    icons = await optionMedia(tx, rows, origin);
  return {
    items: rows.map((r) =>
      optionView(
        r,
        attempt.quote.subtotalIrr,
        r.method_icon_media_asset_id ? (icons.get(r.method_icon_media_asset_id) ?? null) : null,
      ),
    ),
  };
}
export async function selectOption(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  attemptId: string,
  expected: string | undefined,
  rateId: string,
  taxBps: number,
  origin: string,
): Promise<Schemas['ShippingSelectionResult']> {
  const attempt = await checkout.getCheckout(tx, key, token, attemptId);
  requireVersion(attempt.version, expected);
  if (attempt.state !== 'open') throw new DomainError('Conflict', { reasonCode: 'CheckoutClosed' });
  const row = (await optionRows(tx, attempt.address.province, attempt.address.city)).find(
    (i) => i.rate_id === rateId,
  );
  if (!row) throw new DomainError('ResourceNotFound');
  const icons = await optionMedia(tx, [row], origin),
    option = optionView(
      row,
      attempt.quote.subtotalIrr,
      row.method_icon_media_asset_id ? (icons.get(row.method_icon_media_asset_id) ?? null) : null,
    );
  const taxable = BigInt(attempt.quote.subtotalIrr) - BigInt(attempt.quote.discountIrr),
    tax = ((taxable < 0n ? 0n : taxable) * BigInt(taxBps) + 5000n) / 10000n;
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
      methodDescription: row.method_description,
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
