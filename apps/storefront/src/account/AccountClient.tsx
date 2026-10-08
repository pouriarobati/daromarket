'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { components } from '@daromarket/api-client';
import { ProductCard } from '../product-discovery/ProductCard.tsx';
import { publishCart } from '../cart/state.ts';
import { hydrateWishlistState, useWishlistState } from '../wishlist/state.ts';
import { BackInStockAccountList } from '../back-in-stock/BackInStock.tsx';
import { orderTrackingStatus, orderTrackingSteps, shippingEtaText } from './order-tracking.ts';
import { GeoLocationFields } from '../geo/GeoLocationFields.tsx';

type S = components['schemas'];

async function json<T>(response: Response): Promise<T> {
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(String(response.status));
  return payload as T;
}
function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
}
function toman(irr: string) {
  return new Intl.NumberFormat('fa-IR').format(BigInt(irr) / 10n) + ' تومان';
}
function paymentStatus(value: string) {
  return (
    (
      {
        unpaid: 'پرداخت‌نشده',
        authorized: 'تأیید پرداخت',
        paid: 'پرداخت‌شده',
        refund_pending: 'در انتظار بازپرداخت',
        refunded: 'بازپرداخت‌شده',
        failed: 'ناموفق',
      } as Record<string, string>
    )[value] ?? value
  );
}
function mutationHeaders(extra: HeadersInit = {}) {
  return {
    'content-type': 'application/json',
    'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
    ...extra,
  };
}

function dateTime(value: string) {
  return new Intl.DateTimeFormat('fa-IR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function reorderReason(value: S['ReorderSkipReason']): string {
  return (
    (
      {
        product_unavailable: 'محصول دیگر فعال نیست',
        in_store_only: 'این محصول فقط به‌صورت حضوری قابل تهیه است',
        sku_unavailable: 'این گزینه محصول دیگر قابل خرید نیست',
        unpriced: 'قیمت فعلی برای محصول موجود نیست',
        insufficient_inventory: 'موجودی فعلی برای تعداد قبلی کافی نیست',
        quantity_limit: 'تعداد سفارش قبلی خارج از محدودیت فعلی است',
      } as Record<S['ReorderSkipReason'], string>
    )[value] ?? 'در حال حاضر قابل افزودن نیست'
  );
}

function OrderTrackingCard({ order }: { order: S['CustomerAccountOrder'] }) {
  const router = useRouter();
  const steps = orderTrackingSteps(order);
  const eta = shippingEtaText(order);
  const needsAttention = order.shipmentStatus === 'failed';
  const [reorder, setReorder] = useState<S['ReorderResult']>();
  const [reorderBusy, setReorderBusy] = useState(false);
  const [reorderError, setReorderError] = useState('');
  const [trackingCopyStatus, setTrackingCopyStatus] = useState('');

  async function copyTrackingCode() {
    if (!order.trackingCode) return;
    try {
      await navigator.clipboard.writeText(order.trackingCode);
      setTrackingCopyStatus('کد رهگیری کپی شد.');
    } catch {
      setTrackingCopyStatus('کپی خودکار ممکن نشد؛ کد را به‌صورت دستی انتخاب و کپی کنید.');
    }
  }

  async function buyAgain() {
    setReorderBusy(true);
    setReorderError('');
    try {
      const result = await fetch('/api/account/orders/' + order.id + '/reorder/', {
        method: 'POST',
        headers: mutationHeaders(),
      }).then(json<S['ReorderResult']>);
      setReorder(result);
      if (result.cart) publishCart(result.cart);
    } catch {
      setReorderError('ساخت سبد خرید جدید از این سفارش انجام نشد.');
    } finally {
      setReorderBusy(false);
    }
  }

  return (
    <article className="account-order">
      <header className="account-order__header">
        <div>
          <b>سفارش {order.orderNumber}</b>
          <span>{new Date(order.createdAt).toLocaleDateString('fa-IR')}</span>
        </div>
        <strong>{toman(order.totalIrr)}</strong>
      </header>

      <div className="account-order__summary">
        <span className="account-order__status">{orderTrackingStatus(order)}</span>
        <span>{paymentStatus(order.paymentStatus)}</span>
        {order.shippingMethodName && <span>{order.shippingMethodName}</span>}
      </div>

      <ol className="order-timeline" aria-label={'روند سفارش ' + order.orderNumber}>
        {steps.map((step) => (
          <li key={step.key} data-state={step.state}>
            <span className="order-timeline__dot" aria-hidden="true" />
            <span>{step.label}</span>
            {step.state === 'current' && <small>وضعیت فعلی</small>}
          </li>
        ))}
      </ol>

      <div className="account-order__facts">
        {eta && <span>{eta}</span>}
        {order.shippedAt && <span>زمان ارسال: {dateTime(order.shippedAt)}</span>}
        {order.deliveredAt && <span>زمان تحویل: {dateTime(order.deliveredAt)}</span>}
        {order.trackingCode ? (
          <span>
            کد رهگیری مرسوله پستی: <bdi dir="ltr">{order.trackingCode}</bdi>{' '}
            <button
              type="button"
              className="button-secondary"
              onClick={() => void copyTrackingCode()}
              aria-label="کپی کد رهگیری مرسوله"
            >
              کپی کد
            </button>
            {trackingCopyStatus && <small role="status">{trackingCopyStatus}</small>}
          </span>
        ) : order.shipmentStatus !== 'cancelled' && order.status !== 'cancelled' ? (
          <span>کد رهگیری پس از ثبت مرسوله پستی نمایش داده می‌شود.</span>
        ) : null}
      </div>

      {needsAttention && (
        <p className="account-order__attention" role="status">
          وضعیت ارسال این سفارش نیاز به پیگیری دارد. با «به‌روزرسانی وضعیت» آخرین اطلاعات ثبت‌شده را
          دوباره دریافت کنید.
        </p>
      )}

      <div className="account-order__reorder">
        <button
          type="button"
          className="button-secondary"
          disabled={reorderBusy}
          onClick={() => void buyAgain()}
        >
          {reorderBusy ? 'در حال بررسی محصولات…' : 'خرید مجدد در سبد جدید'}
        </button>
        <small>قیمت و موجودی هر محصول با شرایط فعلی دوباره بررسی می‌شود.</small>
      </div>

      {reorderError && (
        <p className="account-error" role="alert">
          {reorderError}
        </p>
      )}
      {reorder && (
        <div className="account-reorder-result" role="status">
          {reorder.cart ? (
            <p>
              {new Intl.NumberFormat('fa-IR').format(reorder.addedUnitCount)} عدد از{' '}
              {new Intl.NumberFormat('fa-IR').format(reorder.addedLineCount)} محصول به سبد جدید
              اضافه شد.
            </p>
          ) : (
            <p>
              هیچ‌کدام از محصولات این سفارش در حال حاضر قابل افزودن نبود؛ سبد فعلی شما تغییر نکرد.
            </p>
          )}
          {reorder.skipped.length > 0 && (
            <>
              <strong>موارد اضافه‌نشده</strong>
              <ul>
                {reorder.skipped.map((item, index) => (
                  <li key={item.title + ':' + index}>
                    {item.title} — {reorderReason(item.reason)}
                  </li>
                ))}
              </ul>
            </>
          )}
          {reorder.cart && (
            <button type="button" onClick={() => router.push('/cart')}>
              مشاهده سبد خرید جدید
            </button>
          )}
        </div>
      )}
    </article>
  );
}

export function LoginForm() {
  const router = useRouter();
  const [challenge, setChallenge] = useState<S['CustomerOtpChallenge']>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function requestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch('/api/account/otp/request/', {
        method: 'POST',
        headers: mutationHeaders(),
        body: JSON.stringify({ mobile: text(form, 'mobile') }),
      });
      setChallenge(await json<S['CustomerOtpChallenge']>(response));
    } catch {
      setError('ارسال کد ورود انجام نشد. شماره موبایل را بررسی کنید و دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!challenge) return;
    setBusy(true);
    setError('');
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch('/api/account/otp/verify/', {
        method: 'POST',
        headers: mutationHeaders(),
        body: JSON.stringify({ challengeId: challenge.challengeId, code: text(form, 'code') }),
      });
      await json<S['CustomerAccountView']>(response);
      router.replace('/account');
      router.refresh();
    } catch {
      setError('کد واردشده معتبر نیست یا منقضی شده است.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="account-panel account-panel--narrow">
      <h1>ورود به حساب دارومارکت</h1>
      <p>برای ورود شماره موبایل ایران را وارد کنید.</p>
      {!challenge ? (
        <form onSubmit={(event) => void requestOtp(event)}>
          <label>
            شماره موبایل
            <input
              name="mobile"
              inputMode="tel"
              autoComplete="tel"
              placeholder="09121234567"
              required
            />
          </label>
          <button type="submit" disabled={busy}>
            {busy ? 'در حال ارسال…' : 'دریافت کد ورود'}
          </button>
        </form>
      ) : (
        <form onSubmit={(event) => void verify(event)}>
          <label>
            کد ۶ رقمی
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
            />
          </label>
          {challenge.developmentCode && (
            <p className="account-dev-code">
              کد محیط توسعه: <b>{challenge.developmentCode}</b>
            </p>
          )}
          <button type="submit" disabled={busy}>
            {busy ? 'در حال بررسی…' : 'ورود'}
          </button>
          <button
            type="button"
            className="button-secondary"
            onClick={() => setChallenge(undefined)}
          >
            تغییر شماره موبایل
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="account-error">
          {error}
        </p>
      )}
    </section>
  );
}

export function AccountPage() {
  const router = useRouter();
  const [account, setAccount] = useState<S['CustomerAccountView']>();
  const [addresses, setAddresses] = useState<S['CustomerAddressView'][]>([]);
  const [orders, setOrders] = useState<S['CustomerAccountOrder'][]>([]);
  const [sessions, setSessions] = useState<S['CustomerSessionView'][]>([]);
  const { wishlist } = useWishlistState();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    const session = await fetch('/api/account/session/', { cache: 'no-store' });
    if (session.status === 401) {
      router.replace('/login');
      return;
    }
    const [profile, addressPage, orderPage, sessionPage] = await Promise.all([
      json<S['CustomerAccountView']>(session),
      fetch('/api/account/addresses/', { cache: 'no-store' }).then(json<S['CustomerAddressPage']>),
      fetch('/api/account/orders/', { cache: 'no-store' }).then(
        json<S['CustomerAccountOrderPage']>,
      ),
      fetch('/api/account/sessions/', { cache: 'no-store' }).then(json<S['CustomerSessionPage']>),
    ]);
    setAccount(profile);
    setAddresses(addressPage.items);
    setOrders(orderPage.items);
    setSessions(sessionPage.items);
  }

  useEffect(() => {
    void load().catch(() => setError('دریافت اطلاعات حساب انجام نشد.'));
    void hydrateWishlistState();
  }, []);

  if (!account) return <p role="status">{error || 'در حال دریافت حساب…'}</p>;

  return (
    <div className="account-page">
      <header className="account-heading">
        <div>
          <h1>حساب کاربری</h1>
          <p>{account.phone}</p>
        </div>
        <button
          type="button"
          className="button-secondary"
          onClick={() =>
            void fetch('/api/account/logout/', {
              method: 'POST',
              headers: mutationHeaders(),
              body: '{}',
            }).then(() => router.replace('/'))
          }
        >
          خروج
        </button>
      </header>

      <nav className="account-nav" aria-label="بخش‌های حساب کاربری">
        <a href="#profile">پروفایل</a>
        <a href="#addresses">آدرس‌ها</a>
        <a href="#wishlist">علاقه‌مندی‌ها</a>
        <a href="#orders">سفارش‌ها</a>
        <a href="#security">امنیت</a>
      </nav>

      {error && (
        <p role="alert" className="account-error">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="account-success">
          {message}
        </p>
      )}

      <section className="account-panel" id="profile">
        <h2>پروفایل</h2>
        <form
          className="account-grid"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void fetch('/api/account/profile/', {
              method: 'PATCH',
              headers: mutationHeaders(),
              body: JSON.stringify({
                displayName: text(form, 'displayName') || null,
                email: text(form, 'email') || null,
                marketingConsent: form.get('marketingConsent') === 'on',
              }),
            })
              .then(json<S['CustomerAccountView']>)
              .then((value) => {
                setAccount(value);
                setMessage('پروفایل ذخیره شد.');
              })
              .catch(() => setError('ذخیره پروفایل انجام نشد.'));
          }}
        >
          <label>
            نام و نام خانوادگی
            <input name="displayName" defaultValue={account.displayName ?? ''} />
          </label>
          <label>
            ایمیل
            <input name="email" type="email" defaultValue={account.email ?? ''} />
          </label>
          <label className="account-check">
            <input
              name="marketingConsent"
              type="checkbox"
              defaultChecked={account.marketingConsent}
            />{' '}
            دریافت پیام‌های بازاریابی
          </label>
          <button type="submit">ذخیره پروفایل</button>
        </form>
      </section>

      <section className="account-panel" id="addresses">
        <h2>آدرس‌ها</h2>
        <div className="account-addresses">
          {addresses.map((address) => (
            <article key={address.id} className="account-address">
              <b>{address.label || address.city}</b>
              <span>
                {address.recipientName} · {address.recipientPhone}
              </span>
              <span>
                {address.province}، {address.city}، {address.addressLine1}
              </span>
              {address.isDefault && <small>آدرس پیش‌فرض</small>}
              <button
                type="button"
                className="button-secondary"
                onClick={() =>
                  void fetch('/api/account/addresses/' + address.id + '/', {
                    method: 'DELETE',
                    headers: mutationHeaders({ 'if-match': '"v' + address.version + '"' }),
                  }).then(() => load())
                }
              >
                حذف
              </button>
            </article>
          ))}
        </div>
        <form
          className="account-grid"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void fetch('/api/account/addresses/', {
              method: 'POST',
              headers: mutationHeaders(),
              body: JSON.stringify({
                label: text(form, 'label') || null,
                recipientName: text(form, 'recipientName'),
                recipientPhone: text(form, 'recipientPhone'),
                provinceId: text(form, 'provinceId'),
                cityId: text(form, 'cityId'),
                addressLine1: text(form, 'addressLine1'),
                addressLine2: text(form, 'addressLine2') || null,
                postalCode: text(form, 'postalCode') || null,
                latitude: null,
                longitude: null,
                isDefault: form.get('isDefault') === 'on',
              }),
            })
              .then(json<S['CustomerAddressView']>)
              .then(async () => {
                event.currentTarget.reset();
                await load();
                setMessage('آدرس ذخیره شد.');
              })
              .catch(() => setError('ذخیره آدرس انجام نشد.'));
          }}
        >
          <label>
            عنوان آدرس
            <input name="label" placeholder="خانه" />
          </label>
          <label>
            نام تحویل‌گیرنده
            <input name="recipientName" required />
          </label>
          <label>
            موبایل تحویل‌گیرنده
            <input name="recipientPhone" defaultValue={account.phone ?? ''} required />
          </label>
          <GeoLocationFields />
          <label className="account-grid__wide">
            آدرس
            <input name="addressLine1" required />
          </label>
          <label className="account-grid__wide">
            ادامه آدرس
            <input name="addressLine2" />
          </label>
          <label>
            کد پستی
            <input name="postalCode" inputMode="numeric" />
          </label>
          <label className="account-check">
            <input name="isDefault" type="checkbox" /> آدرس پیش‌فرض
          </label>
          <button type="submit">افزودن آدرس</button>
        </form>
      </section>

      <section className="account-panel" id="wishlist">
        <h2>علاقه‌مندی‌های من</h2>
        {wishlist?.items.length ? (
          <ul className="product-grid account-wishlist" role="list">
            {wishlist.items.map((product, index) => (
              <li key={product.id}>
                <ProductCard
                  product={product}
                  requestId="account-wishlist"
                  analyticsContext="account_wishlist"
                  analyticsPosition={index + 1}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p>هنوز محصولی به علاقه‌مندی‌ها اضافه نکرده‌اید.</p>
        )}
      </section>

      <BackInStockAccountList />

      <section className="account-panel" id="orders">
        <div className="account-orders-heading">
          <div>
            <h2>سفارش‌های من</h2>
            <p>وضعیت سفارش و ارسال از آخرین اطلاعات ثبت‌شده در سیستم نمایش داده می‌شود.</p>
          </div>
          <button
            type="button"
            className="button-secondary"
            onClick={() =>
              void load()
                .then(() => setMessage('وضعیت سفارش‌ها به‌روزرسانی شد.'))
                .catch(() => setError('به‌روزرسانی وضعیت سفارش‌ها انجام نشد.'))
            }
          >
            به‌روزرسانی وضعیت
          </button>
        </div>
        <div className="account-orders">
          {orders.map((order) => (
            <OrderTrackingCard key={order.id} order={order} />
          ))}
          {!orders.length && <p>هنوز سفارشی با این حساب ثبت نشده است.</p>}
        </div>
      </section>

      <section className="account-panel" id="security">
        <div className="account-security-heading">
          <div>
            <h2>امنیت و نشست‌ها</h2>
            <p>نشست‌های فعال این حساب را بررسی کنید و نشست‌های قدیمی را از راه دور خارج کنید.</p>
          </div>
        </div>
        <div className="account-sessions">
          {sessions.map((session) => (
            <article className="account-session" key={session.id}>
              <div className="account-session__body">
                <div className="account-session__title">
                  <strong>{session.current ? 'این دستگاه' : 'نشست فعال'}</strong>
                  {session.current && <span className="account-session__badge">نشست فعلی</span>}
                </div>
                <span>آخرین فعالیت: {dateTime(session.lastSeenAt)}</span>
                <span>شروع نشست: {dateTime(session.issuedAt)}</span>
                <span>انقضای نشست: {dateTime(session.idleExpiresAt)}</span>
              </div>
              {session.current ? (
                <small>برای پایان این نشست از دکمه خروج بالای صفحه استفاده کنید.</small>
              ) : (
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => {
                    setError('');
                    setMessage('');
                    void fetch('/api/account/sessions/' + session.id + '/', {
                      method: 'DELETE',
                      headers: mutationHeaders(),
                    })
                      .then(json<S['CustomerMutationAck']>)
                      .then(async () => {
                        await load();
                        setMessage('نشست انتخاب‌شده با موفقیت بسته شد.');
                      })
                      .catch(() => setError('بستن نشست انتخاب‌شده انجام نشد.'));
                  }}
                >
                  خروج این نشست
                </button>
              )}
            </article>
          ))}
          {!sessions.length && <p>نشست فعال دیگری برای این حساب ثبت نشده است.</p>}
        </div>
      </section>
    </div>
  );
}
