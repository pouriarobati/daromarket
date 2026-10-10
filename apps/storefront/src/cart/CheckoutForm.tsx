'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { components } from '@daromarket/api-client';
import { readCart, StorefrontCommerceError } from './client.ts';
import { PurchaseProgress } from './PurchaseProgress.tsx';
import { trackStorefrontEvent } from '../analytics/StorefrontAnalytics.tsx';
import { publishCart, refreshCartState } from './state.ts';
import { Alert, EmptyState, LoadingIndicator } from '../ui/Feedback.tsx';
import { GeoLocationFields } from '../geo/GeoLocationFields.tsx';

type S = components['schemas'];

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
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [locationMessage, setLocationMessage] = useState('');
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
      setLocationMessage('مرورگر شما امکان دریافت موقعیت مکانی را ندارد.');
      return;
    }
    setLocationMessage('در حال دریافت موقعیت…');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoordinates({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocationMessage('موقعیت این آدرس برای سرویس‌هایی مثل تیپاکس ثبت شد.');
      },
      () => setLocationMessage('دریافت موقعیت انجام نشد؛ می‌توانید بدون آن ادامه دهید.'),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cart || cart.items.length === 0 || cart.issues.length || belowMinimum) return;
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const body = {
      cartQuoteFingerprint: cart.quoteFingerprint,
      guestName: formText(form, 'guestName'),
      phone: formText(form, 'phone'),
      email: formText(form, 'email') || null,
      provinceId: formText(form, 'provinceId'),
      cityId: formText(form, 'cityId'),
      addressLine1: formText(form, 'addressLine1'),
      addressLine2: formText(form, 'addressLine2') || null,
      postalCode: formText(form, 'postalCode'),
      latitude: coordinates?.latitude ?? null,
      longitude: coordinates?.longitude ?? null,
    };
    try {
      const response = await fetch('/api/checkout/', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'if-match': '"v' + cart.version + '"',
          'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
        },
        body: JSON.stringify(body),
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
    return error ? (
      <Alert tone="danger" announcement="assertive">
        {error}
      </Alert>
    ) : (
      <LoadingIndicator label="در حال بررسی سبد خرید…" />
    );
  if (!cart.items.length)
    return (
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
    );

  return (
    <form className="checkout-form" onSubmit={(event) => void submit(event)} aria-busy={busy}>
      <PurchaseProgress active="details" />
      <header className="checkout-form__header">
        <div>
          <span className="checkout-form__eyebrow">مرحله ۲ از ۳</span>
          <h1>اطلاعات دریافت‌کننده</h1>
          <p>مشخصات تماس و آدرس تحویل را برای ادامه سفارش وارد کنید.</p>
        </div>
        <div className="checkout-form__amount">
          <span>جمع فعلی سبد</span>
          <strong>{toman(cart.subtotalIrr)}</strong>
        </div>
      </header>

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

      <div className="checkout-form__workspace">
        <div className="checkout-form__sections">
          <fieldset disabled={busy || cart.issues.length > 0 || belowMinimum}>
            <legend>مشخصات تماس</legend>
            <p className="checkout-form__section-hint">
              برای هماهنگی سفارش از این اطلاعات استفاده می‌شود.
            </p>
            <div className="checkout-form__grid">
              <label>
                نام و نام خانوادگی
                <input name="guestName" required maxLength={200} autoComplete="name" />
              </label>
              <label>
                شماره موبایل
                <input
                  name="phone"
                  required
                  inputMode="tel"
                  maxLength={32}
                  autoComplete="tel"
                  placeholder="09xxxxxxxxx"
                />
              </label>
              <label className="checkout-form__full">
                ایمیل (اختیاری)
                <input name="email" type="email" maxLength={320} autoComplete="email" />
              </label>
            </div>
          </fieldset>

          <fieldset disabled={busy || cart.issues.length > 0 || belowMinimum}>
            <legend>آدرس تحویل</legend>
            <p className="checkout-form__section-hint">
              روش‌های ارسال متناسب با این آدرس در مرحله بعد نمایش داده می‌شوند.
            </p>
            <div className="checkout-form__grid">
              <GeoLocationFields disabled={busy || cart.issues.length > 0 || belowMinimum} />
              <label className="checkout-form__full">
                آدرس
                <textarea name="addressLine1" required maxLength={500} rows={3} />
              </label>
              <label>
                ادامه آدرس (اختیاری)
                <input name="addressLine2" maxLength={500} />
              </label>
              <label>
                کد پستی
                <input
                  name="postalCode"
                  required
                  minLength={10}
                  maxLength={10}
                  pattern="[0-9]{10}"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  placeholder="۱۰ رقم بدون خط تیره"
                />
              </label>
            </div>
            <div className="checkout-form__location">
              <button
                type="button"
                className="button"
                onClick={captureDeliveryLocation}
                disabled={busy || cart.issues.length > 0 || belowMinimum}
              >
                {coordinates ? 'به‌روزرسانی موقعیت آدرس' : 'ثبت موقعیت این آدرس برای تیپاکس'}
              </button>
              <small>
                فقط اگر آدرس تحویل همین موقعیت است استفاده کنید. بدون ثبت موقعیت، روش‌های دیگری مثل
                پست همچنان قابل استفاده‌اند.
              </small>
              {locationMessage && <p role="status">{locationMessage}</p>}
            </div>
          </fieldset>
        </div>

        <aside className="checkout-form__side">
          <h2>مرحله بعد</h2>
          <p>روش ارسال، هزینه ارسال و مرور نهایی سفارش را انتخاب و بررسی می‌کنید.</p>
          <div>
            <span>جمع کالاها</span>
            <strong>{toman(cart.subtotalIrr)}</strong>
          </div>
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
          {busy ? 'در حال ثبت…' : 'ثبت اطلاعات و ادامه'}
        </button>
      </div>
    </form>
  );
}
