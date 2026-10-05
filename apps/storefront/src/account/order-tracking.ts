import type { components } from '@daromarket/api-client';

type Order = components['schemas']['CustomerAccountOrder'];

export type TrackingStepState = 'complete' | 'current' | 'upcoming';
export type TrackingStep = {
  key: 'placed' | 'confirmed' | 'processing' | 'shipped' | 'delivered';
  label: string;
  state: TrackingStepState;
};

const orderRank: Record<Order['status'], number> = {
  pending: 0,
  confirmed: 1,
  processing: 2,
  shipped: 3,
  delivered: 4,
  cancelled: 0,
};

function shipmentRank(status: Order['shipmentStatus']): number {
  if (status === 'ready') return 2;
  if (status === 'shipped') return 3;
  if (status === 'delivered') return 4;
  return 0;
}

export function orderTrackingSteps(order: Order): TrackingStep[] {
  const labels = [
    ['placed', 'ثبت سفارش'],
    ['confirmed', 'تأیید سفارش'],
    ['processing', 'آماده‌سازی'],
    ['shipped', 'ارسال'],
    ['delivered', 'تحویل'],
  ] as const;
  const rank = Math.max(orderRank[order.status], shipmentRank(order.shipmentStatus));
  return labels.map(([key, label], index) => ({
    key,
    label,
    state:
      order.status === 'cancelled' || order.shipmentStatus === 'cancelled'
        ? index === 0
          ? 'complete'
          : 'upcoming'
        : index < rank
          ? 'complete'
          : index === rank
            ? 'current'
            : 'upcoming',
  }));
}

export function orderTrackingStatus(order: Order): string {
  if (order.status === 'cancelled' || order.shipmentStatus === 'cancelled') return 'لغوشده';
  if (order.shipmentStatus === 'failed') return 'ارسال نیاز به پیگیری دارد';
  if (order.shipmentStatus === 'delivered' || order.status === 'delivered') return 'تحویل‌شده';
  if (order.shipmentStatus === 'shipped' || order.status === 'shipped') return 'در مسیر ارسال';
  if (order.shipmentStatus === 'ready') return 'آماده ارسال';
  if (order.status === 'processing') return 'در حال آماده‌سازی';
  if (order.status === 'confirmed') return 'تأییدشده';
  return 'در انتظار تأیید';
}

export function shippingEtaText(order: Order): string | null {
  const min = order.shippingEtaMinDays;
  const max = order.shippingEtaMaxDays;
  if (min === null || max === null || min < 0 || max < min) return null;
  const number = new Intl.NumberFormat('fa-IR');
  return min === max
    ? `بازه ارسال ثبت‌شده هنگام سفارش: ${number.format(min)} روز`
    : `بازه ارسال ثبت‌شده هنگام سفارش: ${number.format(min)} تا ${number.format(max)} روز`;
}
