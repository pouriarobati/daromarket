import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import { DomainError, requireVersion } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import type { CursorPosition } from '../../foundation/cursor.js';
import { releaseHeldReservation } from '../inventory/reservations.js';
import * as payment from '../payment/application.js';
import * as shipping from '../shipping/application.js';

type Status = Schemas['OrderAdmin']['status'];

export type CheckoutOrderWrite = {
  orderId: string;
  orderNumber: string;
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  subtotalIrr: string;
  discountIrr: string;
  shippingIrr: string;
  taxIrr: string;
  totalIrr: string;
  checkoutAttemptId: string;
  checkoutQuoteId: string;
  province: string;
  city: string;
  addressLine1: string;
  addressLine2: string | null;
  postalCode: string | null;
  shippingMethodCode: string;
  shippingMethodName: string;
  shippingMethodDescription: string | null;
  shippingEtaMinDays: number;
  shippingEtaMaxDays: number;
  latitude: number | null;
  longitude: number | null;
  shippingProvider:
    | {
        code: 'tapin';
        serviceCode: 'post';
        costIrr: string;
        provinceCode: number;
        cityCode: number;
        orderType: number;
        boxId: number;
        packageWeightG: number;
        registerType: number;
        contentType: number;
        payType: number;
        employeeCode: number;
        kioskId: number | null;
      }
    | {
        code: 'tapin';
        serviceCode: 'tipax';
        costIrr: string;
        provinceCode: number;
        cityCode: number;
        metadata: {
          productTypeId: 1 | 2 | 3 | 4;
          paymentType: 10 | 20;
          serviceType: 2 | 7;
          deliveryType: 10 | 20;
          pickupType: 10 | 20;
          registerType: 0 | 2;
          packageWeightG: number;
          enableLabelPrivacy: boolean;
          latitude: number;
          longitude: number;
        };
      }
    | null;
};

export type CheckoutOrderLineWrite = {
  productId: string;
  skuId: string;
  title: string;
  skuCode: string;
  quantity: number;
  unitPriceIrr: string;
  lineTotalIrr: string;
  shippingWeightG: number | null;
  position: number;
};

export async function createCheckoutOrder(
  tx: TransactionContext,
  input: CheckoutOrderWrite,
  lines: CheckoutOrderLineWrite[],
): Promise<void> {
  const provider = input.shippingProvider;
  const postProvider = provider?.serviceCode === 'post' ? provider : null;
  const tipaxMetadata = provider?.serviceCode === 'tipax' ? provider.metadata : null;
  await sql`insert into commerce_order(
    id,order_number,customer_id,customer_name,customer_phone,customer_email,
    status,payment_status,fulfillment_status,subtotal_irr,discount_irr,shipping_irr,tax_irr,total_irr,
    checkout_attempt_id,checkout_quote_id,delivery_province,delivery_city,delivery_address_line1,
    delivery_address_line2,delivery_postal_code,delivery_latitude,delivery_longitude,
    shipping_method_code,shipping_method_name,shipping_method_description,
    shipping_eta_min_days,shipping_eta_max_days,shipping_provider_code,
    shipping_provider_service_code,shipping_provider_cost_irr
  ) values(
    ${input.orderId},${input.orderNumber},${input.customerId},${input.customerName},${input.customerPhone},
    ${input.customerEmail},'pending','unpaid','unfulfilled',${input.subtotalIrr},${input.discountIrr},
    ${input.shippingIrr},${input.taxIrr},${input.totalIrr},${input.checkoutAttemptId},${input.checkoutQuoteId},
    ${input.province},${input.city},${input.addressLine1},${input.addressLine2},${input.postalCode},
    ${input.latitude},${input.longitude},${input.shippingMethodCode},${input.shippingMethodName},
    ${input.shippingMethodDescription},${input.shippingEtaMinDays},${input.shippingEtaMaxDays},
    ${provider?.code ?? null},${provider?.serviceCode ?? null},${provider?.costIrr ?? null}
  )`.execute(tx);
  for (const line of lines)
    await sql`insert into commerce_order_line(
      id,order_id,product_id,sku_id,title,sku_code,quantity,unit_price_irr,line_total_irr,
      shipping_weight_g,position
    ) values(
      ${randomUUID()},${input.orderId},${line.productId},${line.skuId},${line.title},${line.skuCode},
      ${line.quantity},${line.unitPriceIrr},${line.lineTotalIrr},${line.shippingWeightG},${line.position}
    )`.execute(tx);
  await sql`insert into shipment(
    id,order_id,status,method_code,method_name,provider_code,provider_service_code,
    provider_province_code,provider_city_code,provider_order_type,provider_box_id,
    provider_package_weight_g,provider_register_type,provider_content_type,provider_pay_type,
    provider_employee_code,provider_kiosk_id,provider_cost_irr,provider_metadata,registration_state
  ) values(
    ${randomUUID()},${input.orderId},'pending',${input.shippingMethodCode},${input.shippingMethodName},
    ${provider?.code ?? null},${provider?.serviceCode ?? null},${provider?.provinceCode ?? null},
    ${provider?.cityCode ?? null},${postProvider?.orderType ?? null},${postProvider?.boxId ?? null},
    ${postProvider?.packageWeightG ?? null},${postProvider?.registerType ?? null},
    ${postProvider?.contentType ?? null},${postProvider?.payType ?? null},
    ${postProvider?.employeeCode ?? null},${postProvider?.kioskId ?? null},${provider?.costIrr ?? null},
    ${tipaxMetadata ? JSON.stringify(tipaxMetadata) : null}::jsonb,
    ${provider ? 'pending' : 'not_required'}
  )`.execute(tx);
}

export async function attachReservationAndRecordCreation(
  tx: TransactionContext,
  actor: Actor,
  orderId: string,
  reservationId: string,
): Promise<void> {
  await sql`update commerce_order set reservation_id=${reservationId} where id=${orderId}`.execute(
    tx,
  );
  await sql`insert into order_status_history(id,order_id,from_status,to_status,reason,actor_principal_id,actor_service_code) values(${randomUUID()},${orderId},null,'pending','Checkout created order',null,${actor.serviceCode})`.execute(
    tx,
  );
}

const transitions: Record<Status, readonly Status[]> = {
  pending: ['confirmed'],
  confirmed: ['processing'],
  processing: ['shipped'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

type OrderRow = {
  id: string;
  version: string;
  order_number: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  status: Status;
  payment_status: Schemas['OrderAdmin']['paymentStatus'];
  fulfillment_status: Schemas['OrderAdmin']['fulfillmentStatus'];
  subtotal_irr: string;
  discount_irr: string;
  shipping_irr: string;
  tax_irr: string;
  total_irr: string;
  created_at: Date;
  updated_at: Date;
};

function view(row: OrderRow): Schemas['OrderAdmin'] {
  return {
    id: row.id,
    version: String(row.version),
    orderNumber: row.order_number,
    customerId: row.customer_id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerEmail: row.customer_email,
    status: row.status,
    paymentStatus: row.payment_status,
    fulfillmentStatus: row.fulfillment_status,
    subtotalIrr: String(row.subtotal_irr),
    discountIrr: String(row.discount_irr),
    shippingIrr: String(row.shipping_irr),
    taxIrr: String(row.tax_irr),
    totalIrr: String(row.total_irr),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export type OrderListResult = {
  items: Schemas['OrderAdmin'][];
  hasNextPage: boolean;
  nextPosition: CursorPosition | null;
};

export async function listOrders(
  tx: TransactionContext,
  query: Record<string, unknown>,
  position: CursorPosition | null,
): Promise<OrderListResult> {
  const limit = typeof query['limit'] === 'number' ? Math.min(query['limit'], 100) : 25;
  const q = typeof query['q'] === 'string' ? query['q'].trim() : '';
  const status = typeof query['status'] === 'string' ? query['status'] : '';
  const rows = (
    await sql<OrderRow>`
      select id,version::text,order_number,customer_id,customer_name,customer_phone,customer_email,
        status,payment_status,fulfillment_status,subtotal_irr::text,discount_irr::text,
        shipping_irr::text,tax_irr::text,total_irr::text,created_at,updated_at
      from commerce_order
      where (${q}='' or order_number ilike '%' || ${q} || '%'
        or coalesce(customer_name,'') ilike '%' || ${q} || '%'
        or coalesce(customer_phone,'') ilike '%' || ${q} || '%'
        or coalesce(customer_email,'') ilike '%' || ${q} || '%')
        and (${status}='' or status=${status})
        ${
          typeof query['shipmentStatus'] === 'string' || typeof query['shipmentQuery'] === 'string'
            ? sql`and ${shipping.shipmentOrderFilter(typeof query['shipmentQuery'] === 'string' ? query['shipmentQuery'].trim() : '', typeof query['shipmentStatus'] === 'string' ? query['shipmentStatus'] : 'all')}`
            : sql``
        }
        ${
          position
            ? sql`and (created_at,id)<(${new Date(position.sort)}::timestamptz,${position.id}::uuid)`
            : sql``
        }
      order by created_at desc,id desc
      limit ${limit + 1}
    `.execute(tx)
  ).rows;
  const hasNextPage = rows.length > limit;
  const visible = rows.slice(0, limit);
  const last = visible.at(-1);
  return {
    items: visible.map(view),
    hasNextPage,
    nextPosition: hasNextPage && last ? { id: last.id, sort: last.created_at.toISOString() } : null,
  };
}

export async function getOrder(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['OrderDetailAdmin']> {
  const row = (
    await sql<
      OrderRow & {
        delivery_province: string | null;
        delivery_city: string | null;
        delivery_address_line1: string | null;
        delivery_address_line2: string | null;
        delivery_postal_code: string | null;
        shipping_method_code: string | null;
      }
    >`
      select delivery_province,delivery_city,delivery_address_line1,delivery_address_line2,delivery_postal_code,shipping_method_code,id,version::text,order_number,customer_id,customer_name,customer_phone,customer_email,
        status,payment_status,fulfillment_status,subtotal_irr::text,discount_irr::text,
        shipping_irr::text,tax_irr::text,total_irr::text,created_at,updated_at
      from commerce_order where id=${id}
    `.execute(tx)
  ).rows[0];
  if (!row) throw new DomainError('ResourceNotFound');
  const lines = (
    await sql<{
      id: string;
      product_id: string | null;
      sku_id: string | null;
      title: string;
      sku_code: string | null;
      quantity: number;
      unit_price_irr: string;
      line_total_irr: string;
      position: number;
    }>`
      select id,product_id,sku_id,title,sku_code,quantity,unit_price_irr::text,line_total_irr::text,position
      from commerce_order_line where order_id=${id} order by position asc
    `.execute(tx)
  ).rows.map((line) => ({
    id: line.id,
    productId: line.product_id,
    skuId: line.sku_id,
    title: line.title,
    skuCode: line.sku_code,
    quantity: line.quantity,
    unitPriceIrr: String(line.unit_price_irr),
    lineTotalIrr: String(line.line_total_irr),
    position: line.position,
  }));
  const history = (
    await sql<{
      id: string;
      from_status: Status | null;
      to_status: Status;
      reason: string;
      occurred_at: Date;
    }>`
      select id,from_status,to_status,reason,occurred_at
      from order_status_history where order_id=${id} order by occurred_at desc,id desc
    `.execute(tx)
  ).rows.map((entry) => ({
    id: entry.id,
    fromStatus: entry.from_status,
    toStatus: entry.to_status,
    reason: entry.reason,
    occurredAt: entry.occurred_at.toISOString(),
  }));
  const notes = (
    await sql<{ id: string; body: string; created_at: Date }>`
      select id,body,created_at from order_note
      where order_id=${id} order by created_at desc,id desc
    `.execute(tx)
  ).rows.map((note) => ({
    id: note.id,
    body: note.body,
    createdAt: note.created_at.toISOString(),
  }));
  return {
    ...view(row),
    lines,
    history,
    notes,
    shippingMethodCode: row.shipping_method_code,
    deliveryAddress: {
      province: row.delivery_province,
      city: row.delivery_city,
      addressLine1: row.delivery_address_line1,
      addressLine2: row.delivery_address_line2,
      postalCode: row.delivery_postal_code,
    },
  };
}

export async function transitionOrder(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['OrderTransition'],
): Promise<Schemas['OrderDetailAdmin']> {
  const current = await getOrder(tx, id);
  requireVersion(current.version, expected);
  if (!transitions[current.status].includes(input.status))
    throw new DomainError('InvalidStateTransition');
  const fulfillment =
    input.status === 'processing'
      ? 'processing'
      : input.status === 'shipped'
        ? 'shipped'
        : input.status === 'delivered'
          ? 'delivered'
          : input.status === 'cancelled'
            ? 'cancelled'
            : current.fulfillmentStatus;
  await sql`
    update commerce_order
    set status=${input.status},fulfillment_status=${fulfillment},
      version=version+1,updated_at=now()
    where id=${id}
  `.execute(tx);
  if (['processing', 'shipped', 'delivered'].includes(input.status)) {
    const shipment = await shipping.findShipment(tx, id);
    if (shipment) {
      const shipmentStatus =
        input.status === 'processing'
          ? 'ready'
          : input.status === 'shipped'
            ? 'shipped'
            : 'delivered';
      await shipping.updateShipment(tx, actor, id, shipment.version, {
        status: shipmentStatus,
        trackingCode: shipment.trackingCode,
        carrierReference: shipment.carrierReference,
        reason: input.reason,
      });
    }
  }
  await sql`
    insert into order_status_history(
      id,order_id,from_status,to_status,reason,actor_principal_id,actor_service_code
    ) values(
      ${randomUUID()},${id},${current.status},${input.status},${input.reason},
      ${actor.principalId},${actor.serviceCode}
    )
  `.execute(tx);
  await audit(
    tx,
    actor,
    'order.transition',
    'Order',
    id,
    ['status', 'fulfillment_status'],
    input.reason,
  );
  return getOrder(tx, id);
}

export async function cancelOrder(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['OrderCancelWrite'],
  canRefund: boolean,
): Promise<Schemas['OrderCancellationResult']> {
  const current = await getOrder(tx, id);
  requireVersion(current.version, expected);
  if (['shipped', 'delivered', 'cancelled'].includes(current.status))
    throw new DomainError('InvalidStateTransition');

  const row = (
    await sql<{ reservation_id: string | null; payment_status: string }>`
      select reservation_id,payment_status from commerce_order where id=${id} for update
    `.execute(tx)
  ).rows[0]!;
  if (row.payment_status === 'paid') {
    if (!canRefund) throw new DomainError('PermissionDenied');
    const refund = await payment.requestRefund(tx, actor, id, input.reason);
    return { order: await getOrder(tx, id), refund };
  }
  if (['authorized', 'refund_pending', 'refunded'].includes(row.payment_status))
    throw new DomainError('InvalidStateTransition');

  if (row.reservation_id) await releaseHeldReservation(tx, row.reservation_id);
  const shipment = await shipping.findShipment(tx, id);
  if (shipment && !['cancelled', 'delivered'].includes(shipment.status))
    await shipping.updateShipment(tx, actor, id, shipment.version, {
      status: 'cancelled',
      trackingCode: shipment.trackingCode,
      carrierReference: shipment.carrierReference,
      reason: input.reason,
    });
  await sql`
    update commerce_order
    set status='cancelled',fulfillment_status='cancelled',version=version+1,updated_at=now()
    where id=${id}
  `.execute(tx);
  await sql`
    insert into order_status_history(
      id,order_id,from_status,to_status,reason,actor_principal_id,actor_service_code
    ) values(
      ${randomUUID()},${id},${current.status},'cancelled',${input.reason},
      ${actor.principalId},${actor.serviceCode}
    )
  `.execute(tx);
  await audit(
    tx,
    actor,
    'order.cancel',
    'Order',
    id,
    ['status', 'fulfillment_status'],
    input.reason,
  );
  return { order: await getOrder(tx, id), refund: null };
}

export async function addOrderNote(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  input: Schemas['OrderNoteWrite'],
): Promise<Schemas['OrderNoteAdmin']> {
  await getOrder(tx, id);
  const noteId = randomUUID();
  const row = (
    await sql<{ id: string; body: string; created_at: Date }>`
      insert into order_note(id,order_id,body,actor_principal_id,actor_service_code)
      values(${noteId},${id},${input.body},${actor.principalId},${actor.serviceCode})
      returning id,body,created_at
    `.execute(tx)
  ).rows[0]!;
  await audit(tx, actor, 'order.note.add', 'Order', id, ['note'], null);
  return { id: row.id, body: row.body, createdAt: row.created_at.toISOString() };
}
