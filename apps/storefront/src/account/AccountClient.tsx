'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  Heart,
  LayoutDashboard,
  LogOut,
  MapPin,
  MessageSquareText,
  Package,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { AccountReviews } from '../reviews/AccountReviews.tsx';
import type { components } from '@daromarket/api-client';
import { ProductCard } from '../product-discovery/ProductCard.tsx';
import { publishCart } from '../cart/state.ts';
import {
  hydrateWishlistState,
  invalidateWishlistState,
  useWishlistState,
} from '../wishlist/state.ts';
import { orderTrackingStatus, orderTrackingSteps, shippingEtaText } from './order-tracking.ts';
import { GeoLocationFields } from '../geo/GeoLocationFields.tsx';
import { latinDigits, validMobile } from '../ui/form-validation.ts';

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
        {order.checkoutId && (
          <a className="ui-button ui-button--secondary" href={'/checkout/' + order.checkoutId}>
            {['unpaid', 'failed'].includes(order.paymentStatus) && order.status !== 'cancelled'
              ? 'جزئیات و ادامه پرداخت'
              : 'مشاهده رسید سفارش'}
          </a>
        )}
        {order.shippingMethodCode === 'manual_weight_review' && (
          <p>هزینه ارسال جداگانه و پیش از ارسال با شما هماهنگ می‌شود.</p>
        )}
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
    const mobile = latinDigits(text(new FormData(event.currentTarget), 'mobile'));
    if (!validMobile(mobile)) {
      setError('شماره موبایل معتبر وارد کنید؛ مانند ۰۹۱۲۱۲۳۴۵۶۷.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/account/otp/request/', {
        method: 'POST',
        headers: mutationHeaders(),
        body: JSON.stringify({ mobile }),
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
        body: JSON.stringify({
          challengeId: challenge.challengeId,
          code: latinDigits(text(form, 'code')),
        }),
      });
      await json<S['CustomerAccountView']>(response);
      invalidateWishlistState();
      void hydrateWishlistState();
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
          <button type="submit" className="ui-button" disabled={busy}>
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
              pattern="[0-9۰-۹٠-٩]{6}"
              maxLength={6}
              required
            />
          </label>
          {challenge.developmentCode && (
            <p className="account-dev-code">
              کد محیط توسعه: <b>{challenge.developmentCode}</b>
            </p>
          )}
          <button type="submit" className="ui-button" disabled={busy}>
            {busy ? 'در حال بررسی…' : 'ورود'}
          </button>
          <button
            type="button"
            className="ui-button ui-button--secondary"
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

const accountSections = [
  { href: '#overview', label: 'نمای کلی', Icon: LayoutDashboard },
  { href: '#orders', label: 'سفارش‌های من', Icon: Package },
  { href: '#addresses', label: 'آدرس‌های من', Icon: MapPin },
  { href: '#wishlist', label: 'علاقه‌مندی‌ها', Icon: Heart },
  { href: '#reviews', label: 'نظرات من', Icon: MessageSquareText },
  { href: '#profile', label: 'اطلاعات شخصی', Icon: UserRound },
  { href: '#security', label: 'امنیت حساب', Icon: ShieldCheck },
];

export function AccountPage() {
  const router = useRouter();
  const [account, setAccount] = useState<S['CustomerAccountView']>();
  const [addresses, setAddresses] = useState<S['CustomerAddressView'][]>([]);
  const [orders, setOrders] = useState<S['CustomerAccountOrder'][]>([]);
  const [sessions, setSessions] = useState<S['CustomerSessionView'][]>([]);
  const { wishlist } = useWishlistState();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [addressDeleting, setAddressDeleting] = useState<string | null>(null);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressStatus, setAddressStatus] = useState('');
  const [editingAddress, setEditingAddress] = useState<S['CustomerAddressView']>();
  const [profileStatus, setProfileStatus] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [refreshingOrders, setRefreshingOrders] = useState(false);
  const [activeSection, setActiveSection] = useState('#overview');
  useEffect(() => {
    const sync = () => setActiveSection(window.location.hash || '#overview');
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  async function refreshOrders() {
    setRefreshingOrders(true);
    setError('');
    setMessage('');
    try {
      await load();
      setMessage('آخرین وضعیت سفارش‌ها دریافت شد.');
    } catch {
      setError('به‌روزرسانی سفارش‌ها انجام نشد. دوباره تلاش کنید.');
    } finally {
      setRefreshingOrders(false);
    }
  }

  async function load() {
    const session = await fetch('/api/account/session/', { cache: 'no-store' });
    if (session.status === 401) {
      invalidateWishlistState();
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

  if (!account)
    return (
      <div className="account-loading" role="status" aria-live="polite">
        <span className="account-loading__icon" aria-hidden="true">
          <UserRound />
        </span>
        <div>
          <h1>حساب کاربری</h1>
          <p>{error || 'در حال دریافت اطلاعات حساب شما…'}</p>
          {error && (
            <button
              type="button"
              className="ui-button ui-button--secondary"
              onClick={() => void load().catch(() => setError('دریافت اطلاعات حساب انجام نشد.'))}
            >
              تلاش مجدد
            </button>
          )}
        </div>
      </div>
    );

  return (
    <div className="account-page">
      <header className="account-hero">
        <div className="account-hero__identity">
          <span className="account-avatar" aria-hidden="true">
            <UserRound size={27} strokeWidth={1.9} />
          </span>
          <div className="account-hero__copy">
            <span className="account-eyebrow">فضای شخصی دارومارکت</span>
            <h1>حساب کاربری من</h1>
            <p>
              {account.displayName ? account.displayName + ' · ' : ''}
              <bdi dir="ltr">{account.phone}</bdi>
            </p>
          </div>
        </div>
        <button
          type="button"
          className="account-logout"
          onClick={() =>
            void fetch('/api/account/logout/', {
              method: 'POST',
              headers: mutationHeaders(),
              body: '{}',
            })
              .then((response) => {
                if (!response.ok) throw new Error('Logout failed');
                invalidateWishlistState();
                void hydrateWishlistState();
                router.replace('/');
                router.refresh();
              })
              .catch(() => setError('خروج از حساب انجام نشد. دوباره تلاش کنید.'))
          }
        >
          <LogOut size={18} aria-hidden="true" />
          خروج از حساب
        </button>
      </header>

      <div className="account-layout">
        <aside className="account-sidebar">
          <label className="account-section-selector">
            بخش حساب
            <select
              value={
                accountSections.some((item) => item.href === activeSection)
                  ? activeSection
                  : '#overview'
              }
              onChange={(event) => {
                window.location.hash = event.currentTarget.value;
              }}
            >
              {accountSections.map(({ href, label }) => (
                <option key={href} value={href}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <nav className="account-nav" aria-label="فهرست بخش‌های حساب کاربری">
            {accountSections.map(({ href, label, Icon }) => (
              <a
                href={href}
                key={href}
                aria-current={activeSection === href ? 'location' : undefined}
                onClick={() => setActiveSection(href)}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{label}</span>
                <ChevronLeft className="account-nav__chevron" size={16} aria-hidden="true" />
              </a>
            ))}
          </nav>
          <p className="account-sidebar__hint">
            اطلاعات سفارش و آدرس‌ها فقط در حساب شما نمایش داده می‌شوند.
          </p>
        </aside>

        <div className="account-main">
          <section
            className="account-overview"
            id="overview"
            aria-labelledby="account-overview-heading"
          >
            <div className="account-section__intro">
              <div>
                <span className="account-eyebrow">دسترسی سریع</span>
                <h2 id="account-overview-heading">نمای کلی حساب</h2>
                <p>مدیریت خریدها و اطلاعات شخصی، همه در یک جا.</p>
              </div>
            </div>
            <div className="account-overview__grid">
              <a className="account-summary" href="#orders">
                <span className="account-summary__icon">
                  <Package size={22} aria-hidden="true" />
                </span>
                <strong>{new Intl.NumberFormat('fa-IR').format(orders.length)}</strong>
                <span>سفارش ثبت‌شده</span>
                <ChevronLeft size={18} className="account-summary__arrow" aria-hidden="true" />
              </a>
              <a className="account-summary" href="#addresses">
                <span className="account-summary__icon">
                  <MapPin size={22} aria-hidden="true" />
                </span>
                <strong>{new Intl.NumberFormat('fa-IR').format(addresses.length)}</strong>
                <span>آدرس ذخیره‌شده</span>
                <ChevronLeft size={18} className="account-summary__arrow" aria-hidden="true" />
              </a>
              <a className="account-summary" href="#wishlist">
                <span className="account-summary__icon">
                  <Heart size={22} aria-hidden="true" />
                </span>
                <strong>
                  {new Intl.NumberFormat('fa-IR').format(wishlist?.items.length ?? 0)}
                </strong>
                <span>محصول موردعلاقه</span>
                <ChevronLeft size={18} className="account-summary__arrow" aria-hidden="true" />
              </a>
            </div>
          </section>

          <div className="account-feedback" aria-live="polite" aria-atomic="true">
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
          </div>

          <section className="account-panel" id="orders">
            <div className="account-orders-heading">
              <div>
                <h2>سفارش‌های من</h2>
                <p>وضعیت سفارش و ارسال از آخرین اطلاعات ثبت‌شده در سیستم نمایش داده می‌شود.</p>
              </div>
              <button
                type="button"
                className="button-secondary"
                disabled={refreshingOrders}
                onClick={() => void refreshOrders()}
              >
                <RefreshCw size={17} aria-hidden="true" />
                {refreshingOrders ? 'در حال دریافت…' : 'به‌روزرسانی وضعیت'}
              </button>
            </div>
            <div className="account-orders">
              {orders.map((order) => (
                <OrderTrackingCard key={order.id} order={order} />
              ))}
              {!orders.length && (
                <div className="account-empty">
                  <Package size={26} aria-hidden="true" />
                  <strong>هنوز سفارشی ثبت نکرده‌اید</strong>
                  <p>
                    سفارش‌های شما پس از ثبت خرید، همراه با وضعیت ارسال اینجا نمایش داده می‌شوند.
                  </p>
                  <a className="ui-button ui-button--secondary" href="/search/">
                    مشاهده محصولات <ChevronLeft size={17} aria-hidden="true" />
                  </a>
                </div>
              )}
            </div>
          </section>

          <section className="account-panel" id="addresses" aria-labelledby="addresses-heading">
            <div className="account-section__intro">
              <div>
                <h2 id="addresses-heading">آدرس‌های من</h2>
                <p>آدرس‌های ذخیره‌شده برای انتخاب سریع‌تر هنگام خرید.</p>
              </div>
              <button
                type="button"
                className="ui-button ui-button--secondary account-add-address"
                aria-expanded={addressFormOpen}
                aria-controls={addressFormOpen ? 'account-address-form' : undefined}
                onClick={() => {
                  setEditingAddress(undefined);
                  setAddressFormOpen((open) => !open);
                }}
              >
                <Plus size={18} aria-hidden="true" />
                {addressFormOpen ? 'بستن فرم' : 'افزودن آدرس'}
              </button>
            </div>
            <p role="status">{addressStatus}</p>
            <div className="account-addresses">
              {!addresses.length && !addressFormOpen && (
                <div className="account-empty">
                  <MapPin size={26} aria-hidden="true" />
                  <strong>هنوز آدرسی ثبت نکرده‌اید</strong>
                  <p>برای سریع‌تر شدن خرید بعدی، آدرس تحویل خود را ذخیره کنید.</p>
                  <button
                    type="button"
                    className="ui-button ui-button--secondary"
                    onClick={() => setAddressFormOpen(true)}
                  >
                    ثبت اولین آدرس
                  </button>
                </div>
              )}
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
                  <div className="account-address__actions">
                    <button
                      className="ui-button ui-button--secondary"
                      type="button"
                      onClick={() => {
                        setEditingAddress(address);
                        setAddressFormOpen(true);
                      }}
                    >
                      ویرایش آدرس
                    </button>
                    {addressDeleting === address.id ? (
                      <>
                        <span>این آدرس حذف شود؟</span>
                        <button
                          type="button"
                          className="account-danger"
                          onClick={() => {
                            void fetch('/api/account/addresses/' + address.id + '/', {
                              method: 'DELETE',
                              headers: mutationHeaders({
                                'if-match': '"v' + address.version + '"',
                              }),
                            })
                              .then(json<S['CustomerMutationAck']>)
                              .then(async () => {
                                setAddressDeleting(null);
                                await load();
                                setMessage('آدرس حذف شد.');
                              })
                              .catch(() => setError('حذف آدرس انجام نشد.'));
                          }}
                        >
                          بله، حذف شود
                        </button>
                        <button
                          type="button"
                          className="button-secondary"
                          onClick={() => setAddressDeleting(null)}
                        >
                          انصراف
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="button-secondary"
                        onClick={() => setAddressDeleting(address.id)}
                        aria-label={'حذف آدرس ' + (address.label || address.city)}
                      >
                        حذف آدرس
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
            {addressFormOpen && (
              <form
                key={editingAddress?.id ?? 'new'}
                id="account-address-form"
                className="account-grid account-address-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (addressSaving) return;
                  const formElement = event.currentTarget;
                  const form = new FormData(formElement);
                  setAddressSaving(true);
                  setError('');
                  setMessage('');
                  setAddressStatus('');
                  void fetch(
                    '/api/account/addresses/' + (editingAddress ? editingAddress.id + '/' : ''),
                    {
                      method: editingAddress ? 'PUT' : 'POST',
                      headers: mutationHeaders(
                        editingAddress ? { 'if-match': '"v' + editingAddress.version + '"' } : {},
                      ),
                      body: JSON.stringify({
                        label: text(form, 'label') || null,
                        recipientName: text(form, 'recipientName'),
                        recipientPhone: text(form, 'recipientPhone'),
                        provinceId: text(form, 'provinceId'),
                        cityId: text(form, 'cityId'),
                        addressLine1: text(form, 'addressLine1'),
                        addressLine2: text(form, 'addressLine2') || null,
                        postalCode: text(form, 'postalCode') || null,
                        latitude:
                          editingAddress &&
                          text(form, 'provinceId') === editingAddress.provinceId &&
                          text(form, 'cityId') === editingAddress.cityId &&
                          text(form, 'addressLine1') === editingAddress.addressLine1
                            ? editingAddress.latitude
                            : null,
                        longitude:
                          editingAddress &&
                          text(form, 'provinceId') === editingAddress.provinceId &&
                          text(form, 'cityId') === editingAddress.cityId &&
                          text(form, 'addressLine1') === editingAddress.addressLine1
                            ? editingAddress.longitude
                            : null,
                        isDefault: form.get('isDefault') === 'on',
                      }),
                    },
                  )
                    .then(json<S['CustomerAddressView']>)
                    .then(async () => {
                      formElement.reset();
                      await load();
                      setAddressFormOpen(false);
                      setEditingAddress(undefined);
                      setAddressStatus('آدرس با موفقیت ذخیره شد.');
                    })
                    .catch(() => setAddressStatus('ذخیره آدرس انجام نشد. اطلاعات را بررسی کنید.'))
                    .finally(() => setAddressSaving(false));
                }}
              >
                <label>
                  عنوان آدرس
                  <input
                    name="label"
                    placeholder="خانه"
                    defaultValue={editingAddress?.label ?? ''}
                  />
                </label>
                <label>
                  نام تحویل‌گیرنده
                  <input
                    name="recipientName"
                    required
                    defaultValue={editingAddress?.recipientName ?? account.displayName ?? ''}
                  />
                </label>
                <label>
                  موبایل تحویل‌گیرنده
                  <input
                    name="recipientPhone"
                    defaultValue={editingAddress?.recipientPhone ?? account.phone ?? ''}
                    required
                  />
                </label>
                <GeoLocationFields
                  initialProvinceId={editingAddress?.provinceId ?? ''}
                  initialCityId={editingAddress?.cityId ?? ''}
                />
                <label className="account-grid__wide">
                  آدرس
                  <input
                    name="addressLine1"
                    required
                    defaultValue={editingAddress?.addressLine1 ?? ''}
                  />
                </label>
                <label className="account-grid__wide">
                  ادامه آدرس
                  <input name="addressLine2" defaultValue={editingAddress?.addressLine2 ?? ''} />
                </label>
                <label>
                  کد پستی
                  <input
                    name="postalCode"
                    inputMode="numeric"
                    defaultValue={editingAddress?.postalCode ?? ''}
                  />
                </label>
                <label className="account-check">
                  <input
                    name="isDefault"
                    type="checkbox"
                    defaultChecked={editingAddress?.isDefault ?? false}
                  />{' '}
                  آدرس پیش‌فرض
                </label>
                <button type="submit" className="ui-button" disabled={addressSaving}>
                  {addressSaving ? 'در حال ذخیره…' : 'ذخیره آدرس'}
                </button>
              </form>
            )}
          </section>

          <section className="account-panel" id="wishlist" aria-labelledby="wishlist-heading">
            <div className="account-section__intro">
              <div>
                <h2 id="wishlist-heading">علاقه‌مندی‌های من</h2>
                <p>محصولاتی که برای دسترسی دوباره ذخیره کرده‌اید.</p>
              </div>
              <Heart size={21} aria-hidden="true" />
            </div>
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
              <div className="account-empty">
                <Heart size={26} aria-hidden="true" />
                <strong>لیست علاقه‌مندی‌ها خالی است</strong>
                <p>با علامت قلب روی کارت محصولات، اینجا فهرست دلخواهتان را بسازید.</p>
                <a className="ui-button ui-button--secondary" href="/search/">
                  جستجوی محصولات <ChevronLeft size={17} aria-hidden="true" />
                </a>
              </div>
            )}
          </section>

          <AccountReviews />

          <section className="account-panel" id="profile" aria-labelledby="profile-heading">
            <div className="account-section__intro">
              <div>
                <h2 id="profile-heading">اطلاعات شخصی</h2>
                <p>نام و ایمیل شما برای ارتباط و پیگیری سفارش‌ها استفاده می‌شود.</p>
              </div>
              <UserRound size={21} aria-hidden="true" />
            </div>
            <form
              className="account-grid"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                if (profileBusy) return;
                setProfileBusy(true);
                setProfileStatus('');
                setMessage('');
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
                    setProfileStatus('پروفایل ذخیره شد.');
                  })
                  .catch(() => setProfileStatus('ذخیره انجام نشد. دوباره تلاش کنید.'))
                  .finally(() => setProfileBusy(false));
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
                پیشنهادها و تخفیف‌ها را برایم پیامک کن
              </label>
              <button type="submit" className="ui-button" disabled={profileBusy}>
                {profileBusy ? 'در حال ذخیره…' : 'ذخیره تغییرات'}
              </button>
              <p role="status">{profileStatus}</p>
            </form>
          </section>

          <section className="account-panel" id="security">
            <div className="account-security-heading">
              <div>
                <h2>دستگاه‌های واردشده</h2>
                <p>
                  نشست‌های فعال این حساب را بررسی کنید و نشست‌های قدیمی را از راه دور خارج کنید.
                </p>
              </div>
            </div>
            <div className="account-sessions">
              {sessions.map((session) => (
                <article className="account-session" key={session.id}>
                  <div className="account-session__body">
                    <div className="account-session__title">
                      <strong>{session.current ? 'این دستگاه' : 'دستگاه دیگر'}</strong>
                      {session.current && <span className="account-session__badge">نشست فعلی</span>}
                    </div>
                    <span>آخرین فعالیت: {dateTime(session.lastSeenAt)}</span>
                    <span>شروع نشست: {dateTime(session.issuedAt)}</span>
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
      </div>
    </div>
  );
}
