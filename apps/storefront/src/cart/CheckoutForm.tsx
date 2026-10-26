'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { validateForm, validMobile } from '../ui/form-validation.ts';
import { useRouter } from 'next/navigation';
import type { components } from '@daromarket/api-client';
import {
  readOperation,
  saveOperation,
  clearOperation,
  CheckoutResponseError,
  checkoutErrorMessage,
} from './checkout-operation.ts';
import { readCart, StorefrontCommerceError } from './client.ts';
import { PurchaseProgress } from './PurchaseProgress.tsx';
import { trackStorefrontEvent } from '../analytics/StorefrontAnalytics.tsx';
import { publishCart, refreshCartState } from './state.ts';
import { Alert, EmptyState, LoadingIndicator } from '../ui/Feedback.tsx';
import { GeoLocationFields } from '../geo/GeoLocationFields.tsx';
import { ArrowLeft, MapPin, ShieldCheck, Truck, UserRound } from 'lucide-react';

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
  const [resumeAttemptId, setResumeAttemptId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<S['CustomerAccountView']>();
  const [addresses, setAddresses] = useState<S['CustomerAddressView'][]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const selectedAddress = addresses.find((address) => address.id === selectedAddressId);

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
    setResumeAttemptId(null);
    const form = new FormData(event.currentTarget);
    let latest: S['CartView'];
    try {
      latest = (await readCart()).cart;
      setCart(latest);
      publishCart(latest);
    } catch {
      setError('بررسی دوباره سبد خرید انجام نشد؛ اتصال را بررسی کنید و دوباره تلاش کنید.');
      setBusy(false);
      return;
    }
    if (
      !latest.items.length ||
      latest.version !== cart.version ||
      latest.quoteFingerprint !== cart.quoteFingerprint ||
      latest.issues.length
    ) {
      clearOperation('start');
      setError(
        !latest.items.length
          ? 'سبد خرید شما خالی شده است؛ ابتدا کالا اضافه کنید.'
          : 'سبد خرید در این فاصله تغییر کرده است؛ مبلغ و کالاها را بررسی کنید و دوباره ادامه دهید. اطلاعات نشانی حفظ شده است.',
      );
      setBusy(false);
      return;
    }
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
      latitude: null,
      longitude: null,
    };
    const request = JSON.stringify(body);
    try {
      // Only a SHA-256 request signature is persisted, not the recipient's personal data.
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(request));
      const signature = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('');
      const previous = readOperation('start');
      const operation =
        previous?.body === signature && previous.version === cart.version
          ? previous
          : {
              body: signature,
              version: cart.version,
              pending: false,
              key: crypto.randomUUID() + crypto.randomUUID(),
            };
      saveOperation('start', operation);
      const response = await fetch('/api/checkout/', {
        signal: AbortSignal.timeout(20_000),
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'if-match': '"v' + cart.version + '"',
          'idempotency-key': operation.key,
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
        const meta =
          payload && typeof payload === 'object' && 'meta' in payload ? payload.meta : null;
        const reason =
          meta && typeof meta === 'object' && 'reasonCode' in meta ? meta.reasonCode : null;
        if (code === 'Conflict') {
          if (
            reason === 'CheckoutAlreadyOpen' &&
            meta &&
            typeof meta === 'object' &&
            'checkoutAttemptId' in meta &&
            typeof meta.checkoutAttemptId === 'string' &&
            /^[0-9a-f-]{36}$/i.test(meta.checkoutAttemptId)
          ) {
            clearOperation('start');
            router.push('/checkout/' + meta.checkoutAttemptId);
            return;
          }
          setError(
            reason === 'CheckoutAlreadyOpen'
              ? 'یک خرید نیمه‌تمام برای این سبد باز است. از لینک زیر ادامه دهید؛ پس از پایان مهلت آن می‌توانید دوباره شروع کنید.'
              : reason === 'MinimumOrderSubtotalNotMet'
                ? 'مبلغ سبد از حداقل خرید کمتر است؛ سبد خرید را بررسی کنید.'
                : reason === 'EmptyCart'
                  ? 'سبد خرید خالی است؛ ابتدا کالا اضافه کنید.'
                  : reason === 'CartHasIssues'
                    ? 'قیمت، موجودی یا امکان خرید یکی از کالاها تغییر کرده است؛ سبد خرید را بررسی کنید.'
                    : 'شروع خرید ممکن نیست؛ سبد خرید را بررسی کنید و دوباره تلاش کنید.',
          );
          return;
        }
        throw new CheckoutResponseError(
          response.status,
          code,
          typeof reason === 'string' ? reason : '',
        );
      }
      const attempt = payload as S['CheckoutAttemptView'];
      trackStorefrontEvent('checkout_step', {
        resourceId: attempt.id,
        dedupeKey: 'funnel:' + attempt.id + ':details_completed',
        properties: { step: 'details_completed' },
      });
      clearOperation('start');
      router.push('/checkout/' + attempt.id);
    } catch (failure) {
      if (failure instanceof StorefrontCommerceError || failure instanceof CheckoutResponseError) {
        if (failure.code === 'PreconditionFailed') {
          clearOperation('start');
          try {
            const latest = await refreshCartState();
            if (latest) setCart(latest);
          } catch {
            // Preserve the actionable error when the current cart cannot be fetched.
          }
          setError('قیمت یا موجودی سبد تغییر کرده است؛ به سبد خرید برگردید و دوباره بررسی کنید.');
        } else if (failure.code === 'Conflict')
          setError('این سبد در حال حاضر قابل ادامه نیست یا یک پرداخت باز دارد.');
        else
          setError(
            failure instanceof CheckoutResponseError
              ? failure.message
              : checkoutErrorMessage(failure.status, failure.code, ''),
          );
      } else if (failure instanceof Error && failure.message === 'operation-storage') {
        setError(
          'مرورگر امکان ذخیره اطلاعات پیگیری خرید را نمی‌دهد؛ تنظیمات حریم خصوصی یا فضای ذخیره‌سازی مرورگر را بررسی کنید.',
        );
      } else {
        setError(
          'پاسخ شروع خرید دریافت نشد؛ اتصال را بررسی و دوباره ادامه دهید. اگر خرید قبلاً ایجاد شده باشد همان خرید بازیابی می‌شود.',
        );
      }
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
          {resumeAttemptId && (
            <a className="ui-button ui-button--secondary" href={'/checkout/' + resumeAttemptId}>
              ادامهٔ خرید نیمه‌تمام
            </a>
          )}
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
