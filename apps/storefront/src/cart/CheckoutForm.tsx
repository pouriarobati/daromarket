'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { validateForm, validMobile } from '../ui/form-validation.ts';
import { useRouter } from 'next/navigation';
import type { components } from '@daromarket/api-client';
import { readCart, StorefrontCommerceError } from './client.ts';
import { PurchaseProgress } from './PurchaseProgress.tsx';
import { trackStorefrontEvent } from '../analytics/StorefrontAnalytics.tsx';
import { publishCart, refreshCartState } from './state.ts';
import { Alert, EmptyState, LoadingIndicator } from '../ui/Feedback.tsx';
import { GeoLocationFields } from '../geo/GeoLocationFields.tsx';
import {
  ArrowLeft,
  CheckCircle2,
  Info,
  LoaderCircle,
  LocateFixed,
  MapPin,
  MapPinned,
  ShieldCheck,
  Truck,
  UserRound,
} from 'lucide-react';

type S = components['schemas'];

function normalizeDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (digit) =>
    String(
      '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) >= 0 ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) : '٠١٢٣٤٥٦٧٨٩'.indexOf(digit),
    ),
  );
}
function CheckoutHeading({ amount }: { amount?: string }) {
  return (
    <header className="checkout-form__header">
      <div>
        <span className="checkout-form__eyebrow">مرحله ۲ از ۳ · تکمیل نشانی</span>
        <h1 id="checkout-heading">اطلاعات دریافت‌کننده</h1>
        <p>مشخصات دریافت‌کننده را وارد کنید. روش ارسال و هزینه نهایی را در مرحله بعد می‌بینید.</p>
      </div>
      {amount && (
        <div className="checkout-form__amount">
          <span>جمع فعلی سبد</span>
          <strong>{toman(amount)}</strong>
        </div>
      )}
    </header>
  );
}

function formText(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

function toman(irr: string): string {
  return new Intl.NumberFormat('fa-IR').format(BigInt(irr) / 10n) + ' تومان';
}

export function CheckoutForm() {
  const router = useRouter();
  const [cart, setCart] = useState<S['CartView']>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<S['CustomerAccountView']>();
  const [addresses, setAddresses] = useState<S['CustomerAddressView'][]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const selectedAddress = addresses.find((address) => address.id === selectedAddressId);
  const startKey = useRef<{ request: string; key: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([
      fetch('/api/account/session/', { cache: 'no-store', signal: controller.signal }),
      fetch('/api/account/addresses/', { cache: 'no-store', signal: controller.signal }),
    ])
      .then(async ([session, saved]) => {
        if (session.ok && saved.ok) {
          const [profile, page] = await Promise.all([
            session.json() as Promise<S['CustomerAccountView']>,
            saved.json() as Promise<S['CustomerAddressPage']>,
          ]);
          if (!controller.signal.aborted) {
            setAccount(profile);
            setAddresses(page.items);
          }
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [locationMessage, setLocationMessage] = useState('');
  const [locationState, setLocationState] = useState<'idle' | 'loading' | 'success' | 'error'>(
    'idle',
  );
  const belowMinimum =
    cart !== undefined && BigInt(cart.subtotalIrr) < BigInt(cart.minimumOrderSubtotalIrr);

  useEffect(() => {
    void readCart().then(
      ({ cart: value }) => {
        setCart(value);
        publishCart(value);
        trackStorefrontEvent('checkout_start', {
          dedupeKey: 'funnel:recipient',
          properties: { itemCount: value.items.length, subtotalIrr: value.subtotalIrr },
        });
      },
      () => setError('دریافت سبد خرید انجام نشد.'),
    );
  }, []);

  function captureDeliveryLocation() {
    if (!navigator.geolocation) {
      setLocationState('error');
      setLocationMessage('مرورگر شما امکان دریافت موقعیت مکانی را ندارد.');
      return;
    }
    setLocationState('loading');
    setLocationMessage('در حال دریافت موقعیت دستگاه…');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoordinates({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocationState('success');
        setLocationMessage('موقعیت فعلی ثبت شد. مطمئن شوید با نشانی تحویل یکسان است.');
      },
      () => {
        setLocationState('error');
        setLocationMessage(
          coordinates
            ? 'دریافت موقعیت جدید انجام نشد؛ موقعیت ثبت‌شده قبلی حفظ شد.'
            : 'موقعیت دریافت نشد. می‌توانید بدون ثبت موقعیت ادامه دهید.',
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const invalid = validateForm(event.currentTarget);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (!validMobile(formText(new FormData(event.currentTarget), 'phone'))) {
      setError('شماره موبایل معتبر وارد کنید؛ مانند ۰۹۱۲۱۲۳۴۵۶۷.');
      event.currentTarget.querySelector<HTMLInputElement>('[name="phone"]')?.focus();
      return;
    }
    if (!cart || cart.items.length === 0 || cart.issues.length || belowMinimum) return;
    const location = new FormData(event.currentTarget);
    if (!formText(location, 'provinceId') || !formText(location, 'cityId')) {
      setError('لطفاً پس از دریافت فهرست، استان و شهر تحویل را انتخاب کنید.');
      return;
    }
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const body = {
      cartQuoteFingerprint: cart.quoteFingerprint,
      guestName: formText(form, 'guestName'),
      phone: normalizeDigits(formText(form, 'phone')),
      email: formText(form, 'email') || null,
      provinceId: formText(form, 'provinceId'),
      cityId: formText(form, 'cityId'),
      addressLine1: formText(form, 'addressLine1'),
      addressLine2: formText(form, 'addressLine2') || null,
      postalCode: normalizeDigits(formText(form, 'postalCode')),
      latitude: coordinates?.latitude ?? null,
      longitude: coordinates?.longitude ?? null,
    };
    const request = JSON.stringify(body);
    if (startKey.current?.request !== request)
      startKey.current = { request, key: crypto.randomUUID() + crypto.randomUUID() };
    try {
      const response = await fetch('/api/checkout/', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'if-match': '"v' + cart.version + '"',
          'idempotency-key': startKey.current.key,
        },
        body: request,
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const code =
          payload &&
          typeof payload === 'object' &&
          'code' in payload &&
          typeof payload.code === 'string'
            ? payload.code
            : 'ServiceUnavailable';
        throw new StorefrontCommerceError(response.status, code);
      }
      const attempt = payload as S['CheckoutAttemptView'];
      trackStorefrontEvent('checkout_step', {
        resourceId: attempt.id,
        dedupeKey: 'funnel:' + attempt.id + ':details_completed',
        properties: { step: 'details_completed' },
      });
      router.push('/checkout/' + attempt.id);
    } catch (failure) {
      if (failure instanceof StorefrontCommerceError) {
        if (failure.code === 'PreconditionFailed') {
          try {
            const latest = await refreshCartState();
            if (latest) setCart(latest);
          } catch {
            // Preserve the actionable error when the current cart cannot be fetched.
          }
          setError('قیمت یا موجودی سبد تغییر کرده است؛ به سبد خرید برگردید و دوباره بررسی کنید.');
        } else if (failure.code === 'Conflict')
          setError('این سبد در حال حاضر قابل ادامه نیست یا یک پرداخت باز دارد.');
        else setError('شروع فرایند خرید انجام نشد.');
      } else setError('شروع فرایند خرید انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  if (!cart)
    return (
      <section className="checkout-form checkout-form--state" aria-labelledby="checkout-heading">
        <PurchaseProgress active="details" />
        <CheckoutHeading />
        {error ? (
          <div className="checkout-form__recovery">
            <Alert tone="danger" announcement="assertive">
              {error}
            </Alert>
            <p>اتصال را بررسی کنید؛ سبد خرید و اطلاعات شما حذف نشده‌اند.</p>
            <div className="checkout-form__recovery-actions">
              <button className="ui-button" type="button" onClick={() => window.location.reload()}>
                تلاش مجدد
              </button>
              <a className="ui-button ui-button--secondary" href="/cart">
                بازگشت به سبد خرید
              </a>
            </div>
          </div>
        ) : (
          <LoadingIndicator label="در حال بررسی سبد خرید…" />
        )}
      </section>
    );
  if (!cart.items.length)
    return (
      <section className="checkout-form checkout-form--state" aria-labelledby="checkout-heading">
        <PurchaseProgress active="details" />
        <CheckoutHeading />
        <EmptyState
          title="سبد خرید خالی است"
          action={
            <a className="ui-button" href="/search">
              مشاهده محصولات
            </a>
          }
        >
          <p>قبل از شروع پرداخت، محصول موردنظر را به سبد خرید اضافه کنید.</p>
        </EmptyState>
      </section>
    );

  return (
    <form
      className="checkout-form"
      aria-labelledby="checkout-heading"
      noValidate
      onSubmit={(event) => void submit(event)}
      aria-busy={busy}
    >
      <PurchaseProgress active="details" />
      <CheckoutHeading amount={cart.subtotalIrr} />

      {belowMinimum && (
        <Alert tone="warning">
          حداقل مبلغ خرید {toman(cart.minimumOrderSubtotalIrr)} است؛ برای ادامه به سبد خرید برگردید
          و کالاهای بیشتری اضافه کنید. <a href="/cart">بازگشت به سبد خرید</a>
        </Alert>
      )}
      {cart.issues.length > 0 && (
        <Alert tone="warning">
          <span>سبد خرید نیاز به اصلاح دارد.</span>{' '}
          <a href="/cart">بازگشت به سبد خرید و بررسی خطاها</a>
        </Alert>
      )}
      {error && (
        <Alert tone="danger" announcement="assertive">
          {error}
        </Alert>
      )}

      {account && (
        <label>
          اطلاعات ذخیره‌شده
          <select
            value={selectedAddressId}
            disabled={busy}
            onChange={(event) => {
              setSelectedAddressId(event.target.value);
              setCoordinates(null);
              setLocationState('idle');
            }}
          >
            <option value="">ورود نشانی جدید</option>
            {addresses.map((address) => (
              <option key={address.id} value={address.id}>
                {address.label || address.city}
                {address.isDefault ? ' — پیش‌فرض' : ''}
              </option>
            ))}
            <option value="profile">استفاده از مشخصات حساب و نشانی جدید</option>
          </select>
        </label>
      )}
      <div className="checkout-form__workspace" key={selectedAddressId}>
        <div className="checkout-form__sections">
          <fieldset disabled={busy || cart.issues.length > 0 || belowMinimum}>
            <legend>
              <UserRound aria-hidden="true" /> مشخصات تماس
            </legend>
            <p className="checkout-form__section-hint">
              برای هماهنگی سفارش از این اطلاعات استفاده می‌شود.
            </p>
            <div className="checkout-form__grid">
              <label>
                نام و نام خانوادگی
                <input
                  name="guestName"
                  defaultValue={
                    selectedAddress?.recipientName ??
                    (selectedAddressId === 'profile' ? (account?.displayName ?? '') : '')
                  }
                  required
                  maxLength={200}
                  autoComplete="name"
                />
              </label>
              <label>
                شماره موبایل
                <input
                  name="phone"
                  defaultValue={
                    selectedAddress?.recipientPhone ??
                    (selectedAddressId === 'profile' ? (account?.phone ?? '') : '')
                  }
                  required
                  inputMode="tel"
                  maxLength={32}
                  autoComplete="tel"
                  placeholder="09xxxxxxxxx"
                />
              </label>
              <label className="checkout-form__full">
                ایمیل (اختیاری)
                <input
                  name="email"
                  defaultValue={selectedAddressId ? (account?.email ?? '') : ''}
                  type="email"
                  maxLength={320}
                  autoComplete="email"
                />
              </label>
            </div>
          </fieldset>

          <fieldset disabled={busy || cart.issues.length > 0 || belowMinimum}>
            <legend>
              <MapPin aria-hidden="true" /> آدرس تحویل
            </legend>
            <p className="checkout-form__section-hint">
              روش‌های ارسال متناسب با این آدرس در مرحله بعد نمایش داده می‌شوند.
            </p>
            <div className="checkout-form__grid">
              <GeoLocationFields
                initialProvinceId={selectedAddress?.provinceId ?? ''}
                initialCityId={selectedAddress?.cityId ?? ''}
                disabled={busy || cart.issues.length > 0 || belowMinimum}
              />
              <label className="checkout-form__full">
                آدرس
                <textarea
                  name="addressLine1"
                  defaultValue={selectedAddress?.addressLine1 ?? ''}
                  required
                  maxLength={500}
                  rows={3}
                />
              </label>
              <label>
                ادامه آدرس (اختیاری)
                <input
                  name="addressLine2"
                  defaultValue={selectedAddress?.addressLine2 ?? ''}
                  maxLength={500}
                />
              </label>
              <label>
                کد پستی
                <input
                  name="postalCode"
                  defaultValue={selectedAddress?.postalCode ?? ''}
                  required
                  minLength={10}
                  maxLength={10}
                  pattern="[0-9۰-۹٠-٩]{10}"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  placeholder="۱۰ رقم بدون خط تیره"
                />
              </label>
            </div>
            <section
              className="checkout-form__location"
              aria-labelledby="checkout-location-heading"
            >
              <div className="checkout-form__location-intro">
                <span className="checkout-form__location-symbol">
                  <MapPinned aria-hidden="true" />
                </span>
                <div className="checkout-form__location-copy">
                  <div className="checkout-form__location-title">
                    <strong id="checkout-location-heading">موقعیت مکانی تحویل</strong>
                    <span>اختیاری</span>
                  </div>
                  <p id="checkout-location-description">
                    اگر اکنون در محل تحویل هستید، موقعیت دستگاه را برای سرویس‌هایی مانند تیپاکس ثبت
                    کنید.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="ui-button ui-button--secondary checkout-form__location-action"
                onClick={captureDeliveryLocation}
                disabled={
                  busy || cart.issues.length > 0 || belowMinimum || locationState === 'loading'
                }
                aria-busy={locationState === 'loading'}
                aria-describedby="checkout-location-description"
              >
                {locationState === 'loading' ? (
                  <LoaderCircle className="checkout-form__location-spinner" aria-hidden="true" />
                ) : coordinates ? (
                  <CheckCircle2 aria-hidden="true" />
                ) : (
                  <LocateFixed aria-hidden="true" />
                )}
                <span>
                  {locationState === 'loading'
                    ? 'در حال دریافت موقعیت…'
                    : coordinates
                      ? 'به‌روزرسانی موقعیت'
                      : 'ثبت موقعیت فعلی'}
                </span>
              </button>
              <p className="checkout-form__location-note">
                <Info aria-hidden="true" />
                ثبت موقعیت برای ارسال با پست الزامی نیست.
              </p>
              {locationMessage && (
                <p
                  className="checkout-form__location-status"
                  data-state={locationState}
                  role="status"
                >
                  {locationState === 'success' && <CheckCircle2 aria-hidden="true" />}
                  {locationMessage}
                </p>
              )}
            </section>
          </fieldset>
        </div>

        <aside className="checkout-form__side" aria-label="خلاصه و ادامه خرید">
          <h2>خلاصه خرید</h2>
          <p>
            <Truck aria-hidden="true" /> روش ارسال، زمان تحویل و هزینه نهایی در مرحله بعد مشخص
            می‌شود.
          </p>
          <div>
            <span>جمع کالاها</span>
            <strong>{toman(cart.subtotalIrr)}</strong>
          </div>
          <p className="checkout-form__assurance">
            <ShieldCheck aria-hidden="true" /> تا تأیید نهایی سفارش، پرداختی انجام نمی‌شود.
          </p>
        </aside>
      </div>

      <div className="checkout-form__actions">
        <a className="ui-button ui-button--secondary" href="/cart">
          بازگشت به سبد خرید
        </a>
        <button
          className="ui-button"
          type="submit"
          disabled={busy || cart.issues.length > 0 || belowMinimum}
        >
          {busy ? (
            'در حال ثبت…'
          ) : (
            <>
              تأیید اطلاعات و انتخاب ارسال <ArrowLeft aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </form>
  );
}
