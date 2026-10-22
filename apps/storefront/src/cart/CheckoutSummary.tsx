'use client';

import { useEffect, useRef, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { PurchaseProgress } from './PurchaseProgress.tsx';
import { trackStorefrontEvent } from '../analytics/StorefrontAnalytics.tsx';
import { publishCart } from './state.ts';
import { readCheckoutOrRecoveredOrder } from './checkout-loading.ts';

type Attempt = components['schemas']['CheckoutAttemptView'];
type ShippingOption = components['schemas']['ShippingOptionView'];
type ShippingPage = components['schemas']['ShippingOptionPage'];
type OrderResult = components['schemas']['CheckoutOrderResult'];
type OrderRecovery = components['schemas']['CustomerAccountOrder'];

function toman(irr: string | null): string {
  if (irr === null) return 'هنوز محاسبه نشده';
  return new Intl.NumberFormat('fa-IR').format(BigInt(irr) / 10n) + ' تومان';
}

function shippingIcon(media: ShippingOption['icon']): string | null {
  if (!media) return null;
  return [...media.derivatives].sort((a, b) => b.width - a.width)[0]?.url ?? null;
}

function quoteStatus(status: Attempt['quote']['status']): string {
  if (status === 'delivery_unresolved') return 'در انتظار انتخاب روش ارسال';
  if (status === 'ready') return 'آماده ثبت سفارش';
  if (status === 'expired') return 'منقضی‌شده';
  return status;
}

export function CheckoutSummary({ id }: { id: string }) {
  const [attempt, setAttempt] = useState<Attempt>();
  const [options, setOptions] = useState<ShippingOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState<OrderResult | OrderRecovery>();
  const orderKeys = useRef(new Map<string, string>());
  const [localScenario, setLocalScenario] = useState('success');
  const [localBusy, setLocalBusy] = useState(false);
  const [localPaymentError, setLocalPaymentError] = useState('');
  const [localVisible, setLocalVisible] = useState(false);
  const [zibalAvailable, setZibalAvailable] = useState(false);
  const [digipayAvailable, setDigipayAvailable] = useState(false);
  const [digipayBusy, setDigipayBusy] = useState(false);
  const [digipayError, setDigipayError] = useState('');
  const [zibalBusy, setZibalBusy] = useState(false);
  const [zibalError, setZibalError] = useState('');

  useEffect(() => {
    const inLocalBrowser = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    let active = true;
    void fetch('/api/payment-methods/', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return;
        const value = (await response.json()) as {
          methods?: Array<{ code: string }>;
          localSimulatorEnabled?: boolean;
        };
        if (active) {
          setZibalAvailable(value.methods?.some((method) => method.code === 'zibal') ?? false);
          setDigipayAvailable(
            value.methods?.some((method) => method.code === 'digipay_installments') ?? false,
          );
          setLocalVisible(inLocalBrowser && value.localSimulatorEnabled === true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function startZibalPayment() {
    if (zibalBusy) return;
    setZibalBusy(true);
    setZibalError('');
    try {
      const response = await fetch('/api/zibal-payment/' + encodeURIComponent(id) + '/start/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('zibal-payment-start');
      const payload = (await response.json()) as { redirectUrl?: string };
      if (!payload.redirectUrl) throw new Error('zibal-redirect-missing');
      const url = new URL(payload.redirectUrl);
      if (
        url.origin !== 'https://gateway.zibal.ir' ||
        !/^\/start\/[1-9][0-9]{0,15}$/.test(url.pathname)
      )
        throw new Error('zibal-redirect-untrusted');
      window.location.assign(url.toString());
    } catch {
      setZibalError(
        'اتصال به زیبال قطعی نشد. اگر تراکنش آغاز شده باشد، قبل از تلاش دوباره وضعیت پرداخت را بررسی کنید.',
      );
      setZibalBusy(false);
    }
  }

  async function startDigipayPayment() {
    if (digipayBusy) return;
    setDigipayBusy(true);
    setDigipayError('');
    try {
      const response = await fetch('/api/digipay-payment/' + encodeURIComponent(id) + '/start/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('digipay-init-failed');
      const payload = (await response.json()) as { redirectUrl?: string };
      if (!payload.redirectUrl) throw new Error('digipay-redirect-missing');
      const url = new URL(payload.redirectUrl);
      if (
        url.protocol !== 'https:' ||
        !(
          url.hostname === 'uatweb.mydigipay.info' ||
          /^[a-z0-9.-]+\.mydigipay\.com$/.test(url.hostname)
        ) ||
        !url.pathname.startsWith('/web-pay/') ||
        url.username ||
        url.password
      )
        throw new Error('digipay-redirect-untrusted');
      window.location.assign(url.toString());
    } catch {
      setDigipayError('اتصال به دیجی‌پی قطعی نشد. قبل از تلاش مجدد وضعیت تراکنش را بررسی کنید.');
      setDigipayBusy(false);
    }
  }

  async function startLocalPayment() {
    if (localBusy) return;
    setLocalBusy(true);
    setLocalPaymentError('');
    try {
      const response = await fetch('/api/local-payment/' + encodeURIComponent(id) + '/start/', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
        },
        body: JSON.stringify({ scenario: localScenario }),
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('local-payment-start');
      const payload = (await response.json()) as { redirectUrl: string };
      if (!payload.redirectUrl.startsWith('/local-payment/' + id + '?attempt='))
        throw new Error('local-payment-redirect');
      window.location.assign(payload.redirectUrl);
    } catch {
      setLocalPaymentError('شروع شبیه‌سازی پرداخت انجام نشد. وضعیت سفارش را بررسی کنید.');
      setLocalBusy(false);
    }
  }

  function acceptRecoveredOrder(recovered: OrderRecovery) {
    setOrder(recovered);
    publishCart(null);
    trackStorefrontEvent('checkout_step', {
      resourceId: recovered.id,
      dedupeKey: 'funnel:' + recovered.id + ':order_created',
      properties: { step: 'order_created', totalIrr: recovered.totalIrr },
    });
  }

  async function recoverOrder(): Promise<boolean> {
    const response = await fetch('/api/checkout/' + encodeURIComponent(id) + '/result/', {
      cache: 'no-store',
    });
    if (response.status === 404) return false;
    if (!response.ok) throw new Error('order-recovery');
    acceptRecoveredOrder((await response.json()) as OrderRecovery);
    return true;
  }

  async function load() {
    setError('');
    setOptions([]);
    const initial = await readCheckoutOrRecoveredOrder(id);
    if (initial.kind === 'recovered-order') {
      acceptRecoveredOrder(initial.value);
      return;
    }
    const next = initial.value;
    setAttempt(next);
    if (next.quote.status === 'ready') {
      trackStorefrontEvent('checkout_step', {
        resourceId: id,
        dedupeKey: 'funnel:' + id + ':review_ready',
        properties: {
          step: 'review_ready',
          ...(next.quote.totalIrr ? { totalIrr: next.quote.totalIrr } : {}),
        },
      });
    }
    if (next.quote.status === 'delivery_unresolved') {
      const optionResponse = await fetch(
        '/api/checkout/' + encodeURIComponent(id) + '/shipping-options/',
        { cache: 'no-store' },
      );
      if (!optionResponse.ok) {
        const problem: unknown = await optionResponse.json().catch(() => null);
        const reason =
          problem &&
          typeof problem === 'object' &&
          'meta' in problem &&
          problem.meta &&
          typeof problem.meta === 'object' &&
          'reasonCode' in problem.meta
            ? problem.meta.reasonCode
            : null;
        const messages: Record<string, string> = {
          ShippingMinimumProductValue:
            'ارزش کالاهای این سفارش کمتر از حداقل مبلغ پذیرفته‌شده توسط تیپاکس است. لطفاً روش ارسال دیگری انتخاب کنید یا سفارش خود را اصلاح کنید.',
          ShippingProductWeightMissing:
            'وزن ارسال یک یا چند محصول ثبت نشده است؛ امکان استعلام هزینه ارسال وجود ندارد. لطفاً با پشتیبانی تماس بگیرید.',
          ShippingPostalCodeRequired:
            'اطلاعات نشانی یا کد پستی برای محاسبه هزینه ارسال کافی نیست. لطفاً اطلاعات تحویل را بررسی کنید.',
          ShippingCoordinatesRequired:
            'برای ارسال با تیپاکس باید موقعیت مکانی گیرنده در نشانی تحویل ثبت شود.',
          ShippingDestinationUnsupported:
            'در حال حاضر سرویس ارسال انتخاب‌شده این شهر را پوشش نمی‌دهد. لطفاً نشانی یا روش ارسال را تغییر دهید.',
        };
        if (optionResponse.status === 409 && typeof reason === 'string' && messages[reason]) {
          setOptions([]);
          setError(messages[reason]);
          return;
        }
        if (optionResponse.status === 503) {
          setOptions([]);
          setError(
            'استعلام هزینه ارسال موقتاً در دسترس نیست. لطفاً چند دقیقه دیگر دوباره تلاش کنید.',
          );
          return;
        }
        if (optionResponse.status === 404) {
          // Fail closed: do not reveal whether another cart owns the Checkout.
          setError('دسترسی به این فرایند خرید معتبر نیست. از سبد خرید دوباره اقدام کنید.');
          return;
        }
        throw new Error('shipping-options');
      }
      const options = ((await optionResponse.json()) as ShippingPage).items;
      setOptions(options);
      if (!options.length) setError('برای این سبد و نشانی، روش ارسال قابل‌استفاده‌ای پیدا نشد.');
    } else setOptions([]);
  }

  async function placeOrder() {
    if (!attempt || attempt.quote.status !== 'ready') return;
    setBusy(true);
    setError('');
    try {
      const signature = id + ':' + attempt.version + ':' + attempt.quote.quoteFingerprint;
      let key = orderKeys.current.get(signature);
      if (!key) {
        key = crypto.randomUUID() + crypto.randomUUID();
        orderKeys.current.set(signature, key);
      }
      const response = await fetch('/api/checkout/' + encodeURIComponent(id) + '/order/', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'if-match': '"v' + attempt.version + '"',
          'idempotency-key': key,
        },
        body: JSON.stringify({ quoteFingerprint: attempt.quote.quoteFingerprint }),
      });
      if (!response.ok) throw new Error('order');
      const created = (await response.json()) as OrderResult;
      setOrder(created);
      void recoverOrder().catch(() => {});
      publishCart(null);
      trackStorefrontEvent('checkout_step', {
        resourceId: created.orderId,
        dedupeKey: 'funnel:' + created.orderId + ':order_created',
        properties: {
          step: 'order_created',
          totalIrr: created.totalIrr,
        },
      });
    } catch {
      try {
        if (await recoverOrder()) return;
      } catch {
        // Recovery failure is handled by the same bounded user-facing retry path below.
      }
      setError('ثبت سفارش قطعی نشد. وضعیت سفارش را بررسی کنید و سپس دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  function showLoadError(reason: unknown) {
    if (reason instanceof Error && reason.message === 'checkout-not-found') {
      setAttempt(undefined);
      setError(
        'این فرایند خرید در دسترس نیست یا مهلت آن پایان یافته است. از سبد خرید دوباره اقدام کنید.',
      );
      return;
    }
    setError('دریافت اطلاعات خرید انجام نشد. اتصال را بررسی کنید و دوباره تلاش کنید.');
  }

  useEffect(() => {
    void load().catch(showLoadError);
  }, [id]);

  const payable =
    order &&
    ('status' in order ? order.status : order.orderStatus) !== 'cancelled' &&
    ['unpaid', 'failed'].includes(order.paymentStatus);
  if (order)
    return (
      <section className="checkout-summary">
        <PurchaseProgress active="delivery" />
        <div className="ui-feedback ui-feedback--success">
          <h1>سفارش ثبت شد</h1>
          <p>
            شماره سفارش: <strong>{order.orderNumber}</strong>
          </p>
          <p>
            وضعیت پرداخت:{' '}
            <strong>
              {order.paymentStatus === 'paid'
                ? 'پرداخت‌شده'
                : order.paymentStatus === 'failed'
                  ? 'پرداخت ناموفق'
                  : order.paymentStatus === 'refunded'
                    ? 'مبلغ مسترد شده'
                    : 'در انتظار تکمیل پرداخت'}
            </strong>
          </p>
          <p>برای پیگیری امن همین سفارش می‌توانید این صفحه را دوباره باز یا تازه‌سازی کنید.</p>
          <p>
            مبلغ سفارش: <strong>{toman(order.totalIrr)}</strong>
          </p>
          {'deliveryAddress' in order && order.deliveryAddress && (
            <p>
              نشانی تحویل:{' '}
              {[
                order.deliveryAddress.province,
                order.deliveryAddress.city,
                order.deliveryAddress.addressLine1,
                order.deliveryAddress.addressLine2,
              ]
                .filter(Boolean)
                .join('، ')}{' '}
              — کد پستی: {order.deliveryAddress.postalCode || 'ثبت نشده'}
            </p>
          )}
          {('lines' in order ? order.lines : attempt?.quote.lines) && (
            <ul>
              {('lines' in order ? order.lines : attempt?.quote.lines)?.map((line, index) => (
                <li key={index}>
                  {line.title} × {new Intl.NumberFormat('fa-IR').format(line.quantity)}
                </li>
              ))}
            </ul>
          )}
          {'paymentProvider' in order && order.paymentProvider && (
            <p>
              روش پرداخت:{' '}
              {order.paymentProvider === 'zibal'
                ? 'زیبال'
                : order.paymentProvider === 'digipay'
                  ? 'دیجی‌پی'
                  : order.paymentProvider === 'local-simulator'
                    ? 'شبیه‌ساز محلی'
                    : 'درگاه پرداخت'}
            </p>
          )}
          {'shipmentStatus' in order && (
            <p>
              وضعیت ارسال:{' '}
              {order.shipmentStatus === 'delivered'
                ? 'تحویل‌شده'
                : order.shipmentStatus === 'shipped'
                  ? 'ارسال‌شده'
                  : order.shipmentStatus === 'cancelled'
                    ? 'لغوشده'
                    : 'در انتظار آماده‌سازی و ارسال'}
            </p>
          )}
          <a className="ui-button ui-button--secondary" href="/account#orders">
            پیگیری سفارش در حساب
          </a>
          {!zibalAvailable && !digipayAvailable && !localVisible && payable && (
            <p role="status">
              در حال حاضر درگاه پرداخت در دسترس نیست. سفارش شما ثبت شده است؛ برای ادامه بعداً از
              حساب خود اقدام کنید یا با پشتیبانی تماس بگیرید.
            </p>
          )}
          {(attempt?.quote.shippingMethodCode === 'manual_weight_review' ||
            ('shippingMethodCode' in order &&
              order.shippingMethodCode === 'manual_weight_review')) && (
            <p role="status">
              هزینه ارسال در مبلغ پرداختی لحاظ نشده است و تیم پشتیبانی پیش از ارسال، آن را به‌صورت
              جداگانه با شما هماهنگ خواهد کرد.
            </p>
          )}
          {digipayAvailable && payable && (
            <section aria-label="پرداخت اعتباری و اقساطی دیجی‌پی">
              <button
                className="ui-button"
                type="button"
                disabled={digipayBusy}
                onClick={() => void startDigipayPayment()}
              >
                {digipayBusy ? 'در حال اتصال به دیجی‌پی…' : 'پرداخت اقساطی با دیجی‌پی'}
              </button>
              {digipayError && <p role="alert">{digipayError}</p>}
            </section>
          )}
          {zibalAvailable && payable && (
            <section aria-label="درگاه پرداخت زیبال">
              <button
                type="button"
                className="ui-button"
                disabled={zibalBusy}
                onClick={() => void startZibalPayment()}
              >
                {zibalBusy ? 'در حال اتصال به درگاه…' : 'پرداخت آنلاین با زیبال'}
              </button>
              {zibalError && <p role="alert">{zibalError}</p>}
            </section>
          )}
          {localVisible && payable && (
            <section
              aria-label="شبیه‌ساز پرداخت لوکال"
              className="ui-feedback ui-feedback--warning"
            >
              <h2>شبیه‌ساز پرداخت (فقط لوکال)</h2>
              <p>سناریوی بازگشت از درگاه را انتخاب کنید؛ هیچ پولی منتقل نمی‌شود.</p>
              <select
                aria-label="سناریوی درگاه"
                value={localScenario}
                disabled={localBusy}
                onChange={(event) => setLocalScenario(event.target.value)}
              >
                <option value="success">پرداخت موفق</option>
                <option value="failed">پرداخت ناموفق</option>
                <option value="cancelled">انصراف کاربر</option>
                <option value="duplicate_callback">Callback تکراری پس از موفقیت</option>
                <option value="verify_timeout">Timeout هنگام استعلام</option>
                <option value="verify_error">خطای استعلام درگاه</option>
                <option value="amount_mismatch">مغایرت مبلغ پرداخت</option>
              </select>
              <button
                type="button"
                className="ui-button"
                disabled={localBusy}
                onClick={() => void startLocalPayment()}
              >
                {localBusy ? 'در حال آماده‌سازی…' : 'انتقال به درگاه تست'}
              </button>
              {localPaymentError && <p role="alert">{localPaymentError}</p>}
            </section>
          )}
          <button
            className="ui-button"
            type="button"
            onClick={() =>
              void recoverOrder().catch(() => setError('به‌روزرسانی وضعیت سفارش انجام نشد.'))
            }
          >
            به‌روزرسانی وضعیت سفارش
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
      </section>
    );
  if (!attempt)
    return (
      <div>
        <p role="status">{error || 'در حال دریافت اطلاعات خرید…'}</p>
        {error && (
          <div className="checkout-summary__recovery-actions">
            <button type="button" onClick={() => void load().catch(showLoadError)}>
              تلاش دوباره
            </button>
            <a href="/cart">بازگشت به سبد خرید</a>
          </div>
        )}
      </div>
    );
  return (
    <section className="checkout-summary" aria-labelledby="checkout-summary-title" aria-busy={busy}>
      <PurchaseProgress active="delivery" />
      {error && (
        <div role="alert" className="ui-feedback ui-feedback--warning">
          <p>{error}</p>
          <button type="button" disabled={busy} onClick={() => void load().catch(showLoadError)}>
            بررسی دوباره اطلاعات
          </button>
        </div>
      )}
      <header>
        <div>
          <span className="checkout-summary__eyebrow">مرحله ۳ از ۳</span>
          <h1 id="checkout-summary-title">ارسال و مرور سفارش</h1>
          <p>اطلاعات تحویل، روش ارسال و مبلغ سفارش را پیش از ثبت نهایی بررسی کنید.</p>
        </div>
        <span className="ui-badge">{quoteStatus(attempt.quote.status)}</span>
      </header>

      <div className="checkout-summary__grid">
        <article className="checkout-summary__detail">
          <h2>دریافت‌کننده</h2>
          <strong>{attempt.guestName || '—'}</strong>
          <p>{attempt.phone || '—'}</p>
          <p>{attempt.email || 'ایمیل ثبت نشده'}</p>
        </article>
        <article className="checkout-summary__detail">
          <h2>آدرس تحویل</h2>
          <strong>
            {attempt.address.province}، {attempt.address.city}
          </strong>
          <p>{attempt.address.addressLine1}</p>
          {attempt.address.addressLine2 && <p>{attempt.address.addressLine2}</p>}
          {attempt.address.postalCode && <p>کد پستی: {attempt.address.postalCode}</p>}
        </article>
      </div>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>محصول</th>
              <th>تعداد</th>
              <th>قیمت واحد</th>
              <th>جمع</th>
            </tr>
          </thead>
          <tbody>
            {attempt.quote.lines.map((line) => (
              <tr key={line.id}>
                <td data-label="محصول">{line.title}</td>
                <td data-label="تعداد">{line.quantity}</td>
                <td data-label="قیمت واحد">{toman(line.unitSellingIrr)}</td>
                <td data-label="جمع">{toman(line.lineSubtotalIrr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <aside className="checkout-summary__totals">
        <p>
          جمع کالاها <strong>{toman(attempt.quote.subtotalIrr)}</strong>
        </p>
        {BigInt(attempt.quote.discountIrr) > 0n && (
          <p>
            تخفیف اضافی <strong>{toman(attempt.quote.discountIrr)}</strong>
          </p>
        )}
        <p>
          ارسال{' '}
          <strong>
            {attempt.quote.shippingMethodCode === 'manual_weight_review'
              ? 'بعداً با هماهنگی'
              : toman(attempt.quote.shippingIrr)}
          </strong>
        </p>
        <p>
          مالیات <strong>{toman(attempt.quote.taxIrr)}</strong>
        </p>
        <p>
          مبلغ نهایی <strong>{toman(attempt.quote.totalIrr)}</strong>
        </p>
      </aside>
      {attempt.quote.status === 'delivery_unresolved' ? (
        <section className="checkout-summary__shipping">
          <header className="checkout-summary__shipping-heading">
            <h2>روش ارسال</h2>
            <p>یک روش ارسال متناسب با آدرس تحویل انتخاب کنید.</p>
          </header>
          {options.length ? (
            <div className="checkout-summary__shipping-options">
              {options.map((option) => (
                <button
                  key={option.rateId}
                  type="button"
                  className="ui-button ui-button--secondary checkout-summary__shipping-option"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    setError('');
                    void fetch('/api/checkout/' + encodeURIComponent(id) + '/shipping-selection/', {
                      method: 'POST',
                      headers: {
                        'content-type': 'application/json',
                        'if-match': '"v' + attempt.version + '"',
                        'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
                      },
                      body: JSON.stringify({
                        rateId: option.rateId,
                        quotedAmountIrr: option.amountIrr,
                      }),
                    })
                      .then(async (response) => {
                        if (response.status === 412) {
                          await load();
                          throw new Error('shipping-price-changed');
                        }
                        if (!response.ok) throw new Error('shipping');
                        trackStorefrontEvent('checkout_step', {
                          resourceId: id,
                          dedupeKey: 'funnel:' + id + ':shipping_selected',
                          properties: { step: 'shipping_selected', rateId: option.rateId },
                        });
                        await load();
                      })
                      .catch(() => setError('انتخاب روش ارسال انجام نشد.'))
                      .finally(() => setBusy(false));
                  }}
                >
                  <span className="checkout-summary__shipping-icon" aria-hidden="true">
                    {shippingIcon(option.icon) ? (
                      <img src={shippingIcon(option.icon)!} alt="" />
                    ) : (
                      <span>🚚</span>
                    )}
                  </span>
                  <span className="checkout-summary__shipping-content">
                    <b>{option.name}</b>
                    {option.description && (
                      <span className="checkout-summary__shipping-description">
                        {option.description}
                      </span>
                    )}
                    <span className="checkout-summary__shipping-meta">
                      {option.code === 'manual_weight_review' ? (
                        'هزینه ارسال: پس از هماهنگی، جدا از مبلغ سفارش'
                      ) : (
                        <>
                          {toman(option.amountIrr)} · {option.etaMinDays} تا {option.etaMaxDays} روز
                        </>
                      )}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : !error ? (
            <div className="ui-feedback ui-feedback--warning">
              برای این آدرس روش ارسال فعالی تعریف نشده است.
            </div>
          ) : null}
        </section>
      ) : (
        <div className="ui-feedback ui-feedback--success">
          روش ارسال: <b>{attempt.quote.shippingMethodName}</b>
          {attempt.quote.shippingMethodDescription && (
            <span className="checkout-summary__selected-shipping-description">
              {' · ' + attempt.quote.shippingMethodDescription}
            </span>
          )}
          {attempt.quote.shippingMethodCode !== 'manual_weight_review' &&
            attempt.quote.shippingEtaMinDays !== null &&
            attempt.quote.shippingEtaMaxDays !== null &&
            ' · ' +
              attempt.quote.shippingEtaMinDays +
              ' تا ' +
              attempt.quote.shippingEtaMaxDays +
              ' روز'}
        </div>
      )}
      {attempt.quote.shippingMethodCode === 'manual_weight_review' && (
        <div className="ui-feedback ui-feedback--warning" role="status">
          سفارش شما با روش «هماهنگی دستی ارسال» ثبت می‌شود. هزینه ارسال هنوز تعیین نشده و در مبلغ
          قابل پرداخت فعلی نیست؛ تیم پشتیبانی پیش از ارسال، وزن و هزینه نهایی را با شما هماهنگ
          می‌کند. پرداخت این سفارش به‌معنای پرداخت هزینه ارسال نیست.
        </div>
      )}
      <div className="checkout-form__actions">
        <a className="ui-button ui-button--secondary" href="/cart">
          بازگشت به سبد خرید
        </a>
        {attempt.quote.status === 'ready' && (
          <button
            className="ui-button"
            type="button"
            disabled={busy}
            onClick={() => void placeOrder()}
          >
            {busy ? 'در حال ثبت سفارش…' : 'ثبت سفارش'}
          </button>
        )}
      </div>
    </section>
  );
}
