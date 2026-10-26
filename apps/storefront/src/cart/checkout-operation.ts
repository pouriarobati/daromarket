export type CheckoutOperation = { key: string; body: string; version: string; pending: boolean };
const prefix = 'dm-checkout-operation:';
// Persist only order fingerprints/payment scenarios, never recipient or card data.
export function readOperation(
  scope: string,
  storage: Pick<Storage, 'getItem'> = sessionStorage,
): CheckoutOperation | null {
  const raw = storage.getItem(prefix + scope);
  if (!raw) return null;
  const item = JSON.parse(raw) as CheckoutOperation;
  if (
    !item ||
    typeof item.key !== 'string' ||
    typeof item.body !== 'string' ||
    typeof item.version !== 'string' ||
    typeof item.pending !== 'boolean'
  )
    throw new Error('operation-storage');
  return item;
}
export function saveOperation(
  scope: string,
  value: CheckoutOperation,
  storage: Pick<Storage, 'setItem'> = sessionStorage,
) {
  storage.setItem(prefix + scope, JSON.stringify(value));
}
export function clearOperation(
  scope: string,
  storage: Pick<Storage, 'removeItem'> = sessionStorage,
) {
  storage.removeItem(prefix + scope);
}
export function prepareOperation(scope: string, body: string, version: string): CheckoutOperation {
  const previous = readOperation(scope);
  if (previous?.pending) throw new Error('operation-pending');
  const value =
    previous?.body === body && previous.version === version
      ? previous
      : { key: crypto.randomUUID() + crypto.randomUUID(), body, version, pending: false };
  saveOperation(scope, value);
  return value;
}
export class CheckoutResponseError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    public readonly reason: string,
  ) {
    super(checkoutErrorMessage(status, code, reason));
  }
}
const messages: Record<string, string> = {
  InventoryUnavailable: 'موجودی یکی از کالاها کافی نیست؛ سبد تازه را بررسی کنید.',
  RequestInProgress: 'درخواست قبلی هنوز در حال پردازش است؛ ابتدا نتیجه آن را بررسی کنید.',
  IdempotencyConflict:
    'این شناسه به درخواست دیگری تعلق دارد؛ ابتدا نتیجه درخواست قبلی را بازیابی کنید.',
  CheckoutAlreadyOpen: 'برای این سبد خرید نیمه‌تمام وجود دارد؛ همان خرید را ادامه دهید.',
  CheckoutClosed: 'این مرحله بسته شده است؛ نتیجه سفارش قبلی را بررسی کنید.',
  CheckoutQuoteExpired:
    'قیمت و هزینه ارسال نیاز به به‌روزرسانی دارد؛ اطلاعات خرید را تازه‌سازی کنید.',
  CheckoutQuoteNotReady: 'ابتدا روش ارسال را انتخاب و مبلغ نهایی را بررسی کنید.',
  CheckoutQuoteIncomplete: 'اطلاعات قیمت یا ارسال کامل نیست؛ روش ارسال را بررسی کنید.',
  CheckoutProviderSnapshotIncomplete: 'اطلاعات سرویس ارسال کامل نیست؛ با پشتیبانی تماس بگیرید.',
  EmptyCart: 'سبد خرید خالی است؛ ابتدا کالا اضافه کنید.',
  EmptyCheckout: 'این خرید کالایی ندارد؛ به سبد خرید برگردید.',
  CartHasIssues: 'قیمت، موجودی یا امکان خرید بعضی کالاها تغییر کرده است؛ سبد تازه را بررسی کنید.',
  MinimumOrderSubtotalNotMet: 'مبلغ سبد کمتر از حداقل خرید است؛ سبد را اصلاح کنید.',
  ShippingProductWeightMissing: 'وزن ارسال بعضی کالاها ثبت نشده است؛ با پشتیبانی تماس بگیرید.',
  ShippingMethodUnavailable: 'این روش ارسال در دسترس نیست؛ روش دیگری انتخاب کنید.',
  ShippingProviderConfigIncomplete: 'تنظیمات سرویس ارسال کامل نیست؛ با پشتیبانی تماس بگیرید.',
  ShippingMinimumProductValue: 'مبلغ کالاها کمتر از حداقل سرویس ارسال است؛ روش دیگری انتخاب کنید.',
  ShippingPostalCodeRequired: 'کد پستی و نشانی تحویل را بررسی کنید.',
  ShippingCoordinatesRequired: 'این روش ارسال به موقعیت تحویل نیاز دارد؛ روش دیگری انتخاب کنید.',
  ShippingDestinationUnsupported: 'این سرویس، شهر انتخاب‌شده را پوشش نمی‌دهد.',
  OtherPaymentProviderPending: 'نتیجه پرداخت قبلی مشخص نیست؛ ابتدا وضعیت آن را پیگیری کنید.',
  PaymentInitiationPending: 'درخواست قبلی پرداخت در حال بررسی است؛ پرداخت جدید آغاز نشد.',
  OrderCancelled: 'سفارش لغو شده است و امکان پرداخت ندارد.',
  OrderAlreadyPaid: 'این سفارش قبلاً پرداخت شده است؛ وضعیت آن را به‌روزرسانی کنید.',
  PaymentTerminal: 'این پرداخت پایان یافته است؛ وضعیت سفارش را به‌روزرسانی کنید.',
  DigipayCatalogDataIncomplete:
    'اطلاعات کالا برای پرداخت اقساطی کامل نیست؛ با پشتیبانی تماس بگیرید.',
};
export function checkoutErrorMessage(status: number, code: string, reason: string): string {
  if (messages[reason] || messages[code]) return messages[reason] ?? messages[code]!;
  if (status === 412)
    return 'سبد، قیمت یا هزینه ارسال تغییر کرده است؛ اطلاعات تازه را بررسی و دوباره تأیید کنید.';
  if (status === 404 || status === 403)
    return 'دسترسی به این خرید معتبر نیست؛ از سبد خرید یا حساب خود ادامه دهید.';
  if (status === 429) return 'تعداد درخواست‌ها زیاد است؛ کمی صبر کنید و وضعیت قبلی را بررسی کنید.';
  if (status === 400 || status === 422) return 'اطلاعات واردشده معتبر نیست؛ فرم را بررسی کنید.';
  if (status >= 500) return 'نتیجه درخواست مشخص نیست؛ ابتدا وضعیت قبلی را بازیابی کنید.';
  return 'این مرحله قابل ادامه نیست؛ وضعیت خرید را بررسی کنید.';
}
export async function responseError(response: Response): Promise<CheckoutResponseError> {
  const value = (await response.json().catch(() => null)) as {
    code?: unknown;
    meta?: { reasonCode?: unknown };
  } | null;
  return new CheckoutResponseError(
    response.status,
    typeof value?.code === 'string' ? value.code : '',
    typeof value?.meta?.reasonCode === 'string' ? value.meta.reasonCode : '',
  );
}
