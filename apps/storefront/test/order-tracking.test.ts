import test from 'node:test';
import assert from 'node:assert/strict';
import type { components } from '@daromarket/api-client';
import {
  orderTrackingStatus,
  orderTrackingSteps,
  shippingEtaText,
} from '../src/account/order-tracking.js';

type Order = components['schemas']['CustomerAccountOrder'];

function order(patch: Partial<Order> = {}): Order {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    orderNumber: 'DM-1001',
    status: 'pending',
    paymentStatus: 'unpaid',
    totalIrr: '1250000',
    createdAt: '2026-10-05T10:00:00Z',
    shipmentStatus: 'pending',
    shippingMethodName: 'ارسال استاندارد',
    trackingCode: null,
    shippingEtaMinDays: 1,
    shippingEtaMaxDays: 3,
    shippedAt: null,
    deliveredAt: null,
    ...patch,
  };
}

await test('order timeline maps authoritative Order and Shipment states deterministically', () => {
  assert.deepEqual(
    orderTrackingSteps(order()).map((step) => step.state),
    ['current', 'upcoming', 'upcoming', 'upcoming', 'upcoming'],
  );
  assert.deepEqual(
    orderTrackingSteps(order({ status: 'confirmed' })).map((step) => step.state),
    ['complete', 'current', 'upcoming', 'upcoming', 'upcoming'],
  );
  assert.deepEqual(
    orderTrackingSteps(order({ status: 'confirmed', shipmentStatus: 'ready' })).map(
      (step) => step.state,
    ),
    ['complete', 'complete', 'current', 'upcoming', 'upcoming'],
  );
  assert.deepEqual(
    orderTrackingSteps(order({ status: 'processing', shipmentStatus: 'shipped' })).map(
      (step) => step.state,
    ),
    ['complete', 'complete', 'complete', 'current', 'upcoming'],
  );
  assert.deepEqual(
    orderTrackingSteps(order({ status: 'delivered', shipmentStatus: 'delivered' })).map(
      (step) => step.state,
    ),
    ['complete', 'complete', 'complete', 'complete', 'current'],
  );
});

await test('cancelled and failed shipments never imply unobserved future progress', () => {
  assert.deepEqual(
    orderTrackingSteps(order({ status: 'cancelled', shipmentStatus: 'cancelled' })).map(
      (step) => step.state,
    ),
    ['complete', 'upcoming', 'upcoming', 'upcoming', 'upcoming'],
  );
  assert.equal(
    orderTrackingStatus(order({ status: 'processing', shipmentStatus: 'failed' })),
    'ارسال نیاز به پیگیری دارد',
  );
  assert.equal(
    orderTrackingStatus(order({ status: 'cancelled', shipmentStatus: 'cancelled' })),
    'لغوشده',
  );
});

await test('shipping ETA text uses the immutable order-time snapshot only when valid', () => {
  assert.equal(shippingEtaText(order()), 'بازه ارسال ثبت‌شده هنگام سفارش: ۱ تا ۳ روز');
  assert.equal(
    shippingEtaText(order({ shippingEtaMinDays: 2, shippingEtaMaxDays: 2 })),
    'بازه ارسال ثبت‌شده هنگام سفارش: ۲ روز',
  );
  assert.equal(shippingEtaText(order({ shippingEtaMinDays: null })), null);
  assert.equal(shippingEtaText(order({ shippingEtaMinDays: 5, shippingEtaMaxDays: 3 })), null);
});
