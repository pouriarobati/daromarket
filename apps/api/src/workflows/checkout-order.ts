import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { DomainError, requireVersion } from '../foundation/domain-error.js';
import { appendEvent, audit, type Schemas } from '../foundation/records.js';
import { serviceActor, type TransactionContext } from '../foundation/transaction.js';
import * as cart from '../modules/cart/application.js';
import { holdReservation } from '../modules/inventory/reservations.js';

type AttemptRow = {
  id: string;
  version: string;
  state: 'open' | 'order_created' | 'abandoned';
  cart_id: string;
  customer_id: string | null;
  guest_name: string | null;
  guest_phone: string | null;
  guest_email: string | null;
  province: string;
  city: string;
  address_line1: string;
  address_line2: string | null;
  postal_code: string | null;
  quote_id: string;
};

type QuoteRow = {
  id: string;
  status: 'delivery_unresolved' | 'ready' | 'expired';
  subtotal_irr: string;
  discount_irr: string;
  shipping_irr: string | null;
  tax_irr: string | null;
  total_irr: string | null;
  quote_fingerprint: string;
  expires_at: Date;
  shipping_method_code: string | null;
  shipping_method_name: string | null;
  shipping_eta_min_days: number | null;
  shipping_eta_max_days: number | null;
};

type QuoteLine = {
  sku_id: string;
  product_id: string;
  title: string;
  sku_code: string;
  quantity: number;
  unit_selling_irr: string;
  line_subtotal_irr: string;
  position: number;
};

function orderNumber(now: Date): string {
  const date = now.toISOString().slice(0, 10).replaceAll('-', '');
  return 'DM-' + date + '-' + randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase();
}

export async function createOrderFromCheckout(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  attemptId: string,
  expectedAttemptVersion: string | undefined,
  input: Schemas['CheckoutOrderCreateWrite'],
): Promise<Schemas['CheckoutOrderResult']> {
  const owned = await cart.lockOwnedCart(tx, key, token);
  const attempt = (
    await sql<AttemptRow>`
      select id,version::text,state,cart_id,customer_id,guest_name,guest_phone,guest_email,
        province,city,address_line1,address_line2,postal_code,quote_id
      from checkout_attempt
      where id=${attemptId} and cart_id=${owned.id}
      for update
    `.execute(tx)
  ).rows[0];
  if (!attempt) throw new DomainError('ResourceNotFound');
  requireVersion(attempt.version, expectedAttemptVersion);
  if (attempt.state !== 'open') throw new DomainError('Conflict', { reasonCode: 'CheckoutClosed' });

  const quote = (
    await sql<QuoteRow>`
      select id,status,subtotal_irr::text,discount_irr::text,shipping_irr::text,
        tax_irr::text,total_irr::text,quote_fingerprint,expires_at,
        shipping_method_code,shipping_method_name,shipping_eta_min_days,shipping_eta_max_days
      from checkout_quote where id=${attempt.quote_id}
    `.execute(tx)
  ).rows[0];
  if (!quote) throw new DomainError('ResourceNotFound');
  if (quote.status !== 'ready')
    throw new DomainError('Conflict', { reasonCode: 'CheckoutQuoteNotReady' });
  if (quote.expires_at.getTime() <= Date.now())
    throw new DomainError('Conflict', { reasonCode: 'CheckoutQuoteExpired' });
  if (quote.quote_fingerprint !== input.quoteFingerprint)
    throw new DomainError('PreconditionFailed');
  if (
    quote.shipping_irr === null ||
    quote.tax_irr === null ||
    quote.total_irr === null ||
    !quote.shipping_method_code ||
    !quote.shipping_method_name ||
    quote.shipping_eta_min_days === null ||
    quote.shipping_eta_max_days === null
  )
    throw new DomainError('Conflict', { reasonCode: 'CheckoutQuoteIncomplete' });
  const currentCart = await cart.readCart(tx, key, token);
  if (
    currentCart.version !== owned.version ||
    currentCart.quoteFingerprint !== quote.quote_fingerprint
  )
    throw new DomainError('PreconditionFailed');
  if (currentCart.issues.length) throw new DomainError('Conflict', { reasonCode: 'CartHasIssues' });

  const lines = (
    await sql<QuoteLine>`
      select sku_id,product_id,title,sku_code,quantity,unit_selling_irr::text,
        line_subtotal_irr::text,position
      from checkout_quote_line where quote_id=${quote.id}
      order by position,id
    `.execute(tx)
  ).rows;
  if (!lines.length) throw new DomainError('Conflict', { reasonCode: 'EmptyCheckout' });

  const actor = serviceActor('storefront-checkout');
  const now = (await sql<{ value: Date }>`select transaction_timestamp() value`.execute(tx))
    .rows[0]!.value;
  const orderId = randomUUID();
  const number = orderNumber(now);

  await sql`
    insert into commerce_order(
      id,order_number,customer_id,customer_name,customer_phone,customer_email,
      status,payment_status,fulfillment_status,subtotal_irr,discount_irr,shipping_irr,tax_irr,total_irr,
      checkout_attempt_id,checkout_quote_id,delivery_province,delivery_city,
      delivery_address_line1,delivery_address_line2,delivery_postal_code,
      shipping_method_code,shipping_method_name,shipping_eta_min_days,shipping_eta_max_days
    ) values(
      ${orderId},${number},${attempt.customer_id},${attempt.guest_name},${attempt.guest_phone},
      ${attempt.guest_email},'pending','unpaid','unfulfilled',${quote.subtotal_irr},
      ${quote.discount_irr},${quote.shipping_irr},${quote.tax_irr},${quote.total_irr},
      ${attempt.id},${quote.id},${attempt.province},${attempt.city},${attempt.address_line1},
      ${attempt.address_line2},${attempt.postal_code},${quote.shipping_method_code},
      ${quote.shipping_method_name},${quote.shipping_eta_min_days},${quote.shipping_eta_max_days}
    )
  `.execute(tx);

  for (const line of lines)
    await sql`
      insert into commerce_order_line(
        id,order_id,product_id,sku_id,title,sku_code,quantity,unit_price_irr,line_total_irr,position
      ) values(
        ${randomUUID()},${orderId},${line.product_id},${line.sku_id},${line.title},
        ${line.sku_code},${line.quantity},${line.unit_selling_irr},${line.line_subtotal_irr},
        ${line.position}
      )
    `.execute(tx);

  await sql`
    insert into shipment(id,order_id,status,method_code,method_name)
    values(${randomUUID()},${orderId},'pending',${quote.shipping_method_code},${quote.shipping_method_name})
  `.execute(tx);

  const reservation = await holdReservation(
    tx,
    attempt.id,
    orderId,
    lines.map((line) => ({ skuId: line.sku_id, quantity: line.quantity })),
  );
  await sql`update commerce_order set reservation_id=${reservation.id} where id=${orderId}`.execute(
    tx,
  );
  await sql`
    insert into order_status_history(
      id,order_id,from_status,to_status,reason,actor_principal_id,actor_service_code
    ) values(
      ${randomUUID()},${orderId},null,'pending','Checkout created order',
      null,${actor.serviceCode}
    )
  `.execute(tx);

  await sql`
    update checkout_attempt
    set state='order_created',order_id=${orderId},version=version+1,updated_at=now()
    where id=${attempt.id}
  `.execute(tx);
  await sql`
    update cart
    set state='converted',converted_order_id=${orderId},version=version+1,updated_at=now()
    where id=${owned.id}
  `.execute(tx);

  await audit(tx, actor, 'order.create', 'Order', orderId, ['order', 'reservation'], 'Checkout');
  await appendEvent(tx, actor, 'order.created.v1', 'Order', orderId, '1', {
    orderId,
    orderNumber: number,
    reservationId: reservation.id,
  });

  return {
    orderId,
    orderNumber: number,
    reservationId: reservation.id,
    reservationExpiresAt: reservation.expiresAt,
    orderStatus: 'pending',
    paymentStatus: 'unpaid',
    totalIrr: quote.total_irr,
  };
}
