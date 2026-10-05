'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { components } from '@daromarket/api-client';
import { ProductCard } from '../product-discovery/ProductCard.tsx';
import { hydrateWishlistState, useWishlistState } from '../wishlist/state.ts';
import { BackInStockAccountList } from '../back-in-stock/BackInStock.tsx';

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
function orderStatus(value: string) {
  return (
    (
      {
        pending: 'در انتظار تأیید',
        confirmed: 'تأییدشده',
        processing: 'در حال آماده‌سازی',
        shipped: 'ارسال‌شده',
        delivered: 'تحویل‌شده',
        cancelled: 'لغوشده',
      } as Record<string, string>
    )[value] ?? value
  );
}
function paymentStatus(value: string) {
  return (
    (
      {
        unpaid: 'پرداخت‌نشده',
        authorized: 'تأیید پرداخت',
        paid: 'پرداخت‌شده',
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
  const { wishlist } = useWishlistState();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    const session = await fetch('/api/account/session/', { cache: 'no-store' });
    if (session.status === 401) {
      router.replace('/login');
      return;
    }
    const [profile, addressPage, orderPage] = await Promise.all([
      json<S['CustomerAccountView']>(session),
      fetch('/api/account/addresses/', { cache: 'no-store' }).then(json<S['CustomerAddressPage']>),
      fetch('/api/account/orders/', { cache: 'no-store' }).then(
        json<S['CustomerAccountOrderPage']>,
      ),
    ]);
    setAccount(profile);
    setAddresses(addressPage.items);
    setOrders(orderPage.items);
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

      <section className="account-panel">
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

      <section className="account-panel">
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
                province: text(form, 'province'),
                city: text(form, 'city'),
                addressLine1: text(form, 'addressLine1'),
                addressLine2: text(form, 'addressLine2') || null,
                postalCode: text(form, 'postalCode') || null,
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
          <label>
            استان
            <input name="province" required />
          </label>
          <label>
            شهر
            <input name="city" required />
          </label>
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
        <h2>سفارش‌های من</h2>
        <div className="account-orders">
          {orders.map((order) => (
            <article key={order.id} className="account-order">
              <div>
                <b>{order.orderNumber}</b>
                <span>{new Date(order.createdAt).toLocaleDateString('fa-IR')}</span>
              </div>
              <span>
                {orderStatus(order.status)} · {paymentStatus(order.paymentStatus)}
              </span>
              <strong>{toman(order.totalIrr)}</strong>
            </article>
          ))}
          {!orders.length && <p>هنوز سفارشی با این حساب ثبت نشده است.</p>}
        </div>
      </section>
    </div>
  );
}
