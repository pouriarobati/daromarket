import { randomUUID } from 'node:crypto';
import { DomainError, requireVersion } from '../foundation/domain-error.js';
import { appendEvent, audit, type Schemas } from '../foundation/records.js';
import { serviceActor, type TransactionContext } from '../foundation/transaction.js';
import * as cart from '../modules/cart/application.js';
import * as checkout from '../modules/checkout/application.js';
import * as checkoutPolicy from '../modules/cart/policy.js';
import { holdReservation } from '../modules/inventory/reservations.js';
import * as order from '../modules/order/application.js';
import { enqueueSms } from '../modules/notification/sms-outbox.js';
import { createNotification } from '../modules/notification/application.js';
import { recordCheckoutOrderAttribution } from '../modules/analytics/checkout-attribution.js';

/* persistence for checkout/order snapshots is owned by their application modules */
function orderNumber(now: Date): string {
  const date = now.toISOString().slice(0, 10).replaceAll('-', '');
  return 'DM-' + date + '-' + randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase();
}

function tipaxSnapshot(value: unknown): {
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
} {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new DomainError('Conflict', { reasonCode: 'CheckoutProviderSnapshotIncomplete' });
  const record = value as Record<string, unknown>;
  const productTypeId = record['productTypeId'];
  const paymentType = record['paymentType'];
  const serviceType = record['serviceType'];
  const deliveryType = record['deliveryType'];
  const pickupType = record['pickupType'];
  const registerType = record['registerType'];
  const packageWeightG = record['packageWeightG'];
  const enableLabelPrivacy = record['enableLabelPrivacy'];
  const latitude = record['latitude'];
  const longitude = record['longitude'];
  if (
    ![1, 2, 3, 4].includes(productTypeId as number) ||
    ![10, 20].includes(paymentType as number) ||
    ![2, 7].includes(serviceType as number) ||
    ![10, 20].includes(deliveryType as number) ||
    ![10, 20].includes(pickupType as number) ||
    ![0, 2].includes(registerType as number) ||
    typeof packageWeightG !== 'number' ||
    !Number.isInteger(packageWeightG) ||
    packageWeightG < 0 ||
    packageWeightG > 5000 ||
    typeof enableLabelPrivacy !== 'boolean' ||
    typeof latitude !== 'number' ||
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    typeof longitude !== 'number' ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  )
    throw new DomainError('Conflict', { reasonCode: 'CheckoutProviderSnapshotIncomplete' });
  return {
    productTypeId: productTypeId as 1 | 2 | 3 | 4,
    paymentType: paymentType as 10 | 20,
    serviceType: serviceType as 2 | 7,
    deliveryType: deliveryType as 10 | 20,
    pickupType: pickupType as 10 | 20,
    registerType: registerType as 0 | 2,
    packageWeightG,
    enableLabelPrivacy,
    latitude,
    longitude,
  };
}

export async function createOrderFromCheckout(
  tx: TransactionContext,
  key: Buffer,
  token: string,
  attemptId: string,
  expectedAttemptVersion: string | undefined,
  input: Schemas['CheckoutOrderCreateWrite'],
  measurementSessionId: string,
): Promise<Schemas['CheckoutOrderResult']> {
  const owned = await cart.lockOwnedCart(tx, key, token);
  const attempt = await checkout.lockOrderCheckoutAttempt(tx, attemptId, owned.id);
  requireVersion(attempt.version, expectedAttemptVersion);
  if (attempt.state !== 'open') throw new DomainError('Conflict', { reasonCode: 'CheckoutClosed' });

  const quote = await checkout.getOrderCheckoutQuote(tx, attempt.quoteId);
  if (quote.status !== 'ready')
    throw new DomainError('Conflict', { reasonCode: 'CheckoutQuoteNotReady' });
  if (quote.expiresAt.getTime() <= Date.now())
    throw new DomainError('Conflict', { reasonCode: 'CheckoutQuoteExpired' });
  if (quote.quoteFingerprint !== input.quoteFingerprint)
    throw new DomainError('PreconditionFailed');
  if (
    quote.shippingIrr === null ||
    quote.taxIrr === null ||
    quote.totalIrr === null ||
    !quote.shippingMethodCode ||
    !quote.shippingMethodName ||
    quote.shippingEtaMinDays === null ||
    quote.shippingEtaMaxDays === null
  )
    throw new DomainError('Conflict', { reasonCode: 'CheckoutQuoteIncomplete' });
  const currentCart = await cart.readCart(tx, key, token);
  await checkoutPolicy.assertMinimumSubtotal(tx, currentCart.subtotalIrr);
  if (
    currentCart.version !== owned.version ||
    currentCart.quoteFingerprint !== quote.quoteFingerprint
  )
    throw new DomainError('PreconditionFailed');
  if (currentCart.issues.length) throw new DomainError('Conflict', { reasonCode: 'CartHasIssues' });

  const lines = await checkout.listOrderCheckoutLines(tx, quote.id);
  if (!lines.length) throw new DomainError('Conflict', { reasonCode: 'EmptyCheckout' });

  let shippingProvider: order.CheckoutOrderWrite['shippingProvider'] = null;
  if (quote.shippingProviderCode !== null) {
    if (
      quote.shippingProviderCode !== 'tapin' ||
      quote.shippingProviderCostIrr === null ||
      quote.shippingProviderProvinceCode === null ||
      quote.shippingProviderCityCode === null ||
      (quote.shippingProviderServiceCode !== 'post' &&
        quote.shippingProviderServiceCode !== 'tipax')
    )
      throw new DomainError('Conflict', { reasonCode: 'CheckoutProviderSnapshotIncomplete' });
    if (lines.some((line) => line.shippingWeightG === null))
      throw new DomainError('Conflict', { reasonCode: 'ShippingProductWeightMissing' });

    if (quote.shippingProviderServiceCode === 'post') {
      if (
        quote.shippingProviderOrderType === null ||
        quote.shippingProviderBoxId === null ||
        quote.shippingProviderPackageWeightG === null ||
        quote.shippingProviderRegisterType === null ||
        quote.shippingProviderContentType === null ||
        quote.shippingProviderPayType === null ||
        quote.shippingProviderEmployeeCode === null
      )
        throw new DomainError('Conflict', { reasonCode: 'CheckoutProviderSnapshotIncomplete' });
      shippingProvider = {
        code: 'tapin',
        serviceCode: 'post',
        costIrr: quote.shippingProviderCostIrr,
        provinceCode: quote.shippingProviderProvinceCode,
        cityCode: quote.shippingProviderCityCode,
        orderType: quote.shippingProviderOrderType,
        boxId: quote.shippingProviderBoxId,
        packageWeightG: quote.shippingProviderPackageWeightG,
        registerType: quote.shippingProviderRegisterType,
        contentType: quote.shippingProviderContentType,
        payType: quote.shippingProviderPayType,
        employeeCode: quote.shippingProviderEmployeeCode,
        kioskId: quote.shippingProviderKioskId,
      };
    } else {
      shippingProvider = {
        code: 'tapin',
        serviceCode: 'tipax',
        costIrr: quote.shippingProviderCostIrr,
        provinceCode: quote.shippingProviderProvinceCode,
        cityCode: quote.shippingProviderCityCode,
        metadata: tipaxSnapshot(quote.shippingProviderMetadata),
      };
    }
  }

  const actor = serviceActor('storefront-checkout');
  const now = new Date();
  const orderId = randomUUID();
  const number = orderNumber(now);
  await order.createCheckoutOrder(
    tx,
    {
      orderId,
      orderNumber: number,
      customerId: attempt.customerId,
      customerName: attempt.guestName,
      customerPhone: attempt.guestPhone,
      customerEmail: attempt.guestEmail,
      subtotalIrr: quote.subtotalIrr,
      discountIrr: quote.discountIrr,
      shippingIrr: quote.shippingIrr,
      taxIrr: quote.taxIrr,
      totalIrr: quote.totalIrr,
      checkoutAttemptId: attempt.id,
      checkoutQuoteId: quote.id,
      province: attempt.province,
      city: attempt.city,
      addressLine1: attempt.addressLine1,
      addressLine2: attempt.addressLine2,
      postalCode: attempt.postalCode,
      latitude: attempt.latitude,
      longitude: attempt.longitude,
      shippingMethodCode: quote.shippingMethodCode,
      shippingMethodName: quote.shippingMethodName,
      shippingMethodDescription: quote.shippingMethodDescription,
      shippingEtaMinDays: quote.shippingEtaMinDays,
      shippingEtaMaxDays: quote.shippingEtaMaxDays,
      shippingProvider,
    },
    lines.map((line) => ({
      productId: line.productId,
      skuId: line.skuId,
      title: line.title,
      skuCode: line.skuCode,
      quantity: line.quantity,
      unitPriceIrr: line.unitSellingIrr,
      lineTotalIrr: line.lineSubtotalIrr,
      shippingWeightG: line.shippingWeightG,
      position: line.position,
    })),
  );
  if (quote.shippingMethodCode === 'manual_weight_review') {
    await createNotification(tx, {
      dedupeKey: 'manual-shipping-weight:' + orderId,
      severity: 'warning',
      title: 'سفارش نیازمند تأیید وزن و هماهنگی هزینه ارسال',
      body: 'این سفارش ثبت شده است، اما وزن یک یا چند قلم تأیید نشده و هزینه ارسال هنوز تعیین نشده است. وزن ناخالص همه اقلام و هزینه ارسال را پیش از تحویل به سرویس‌دهنده با مشتری هماهنگ کنید. هیچ ثبت خودکاری در Tapin/Tipax انجام نمی‌شود.',
      audienceCapability: 'order.transition',
      resourceType: 'Order',
      resourceId: orderId,
    });
  }
  await recordCheckoutOrderAttribution(tx, orderId, measurementSessionId);

  const reservation = await holdReservation(
    tx,
    attempt.id,
    orderId,
    lines.map((line) => ({ skuId: line.skuId, quantity: line.quantity })),
  );
  await order.attachReservationAndRecordCreation(tx, actor, orderId, reservation.id);
  await checkout.completeOrderCheckout(tx, attempt.id, owned.id, orderId);

  await audit(tx, actor, 'order.create', 'Order', orderId, ['order', 'reservation'], 'Checkout');
  await enqueueSms(tx, 'order_created', 'order', orderId);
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
    totalIrr: quote.totalIrr,
  };
}
