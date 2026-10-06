'use client';

import { useEffect, useRef, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { PurchaseProgress } from './PurchaseProgress.tsx';
import { trackStorefrontEvent } from '../analytics/StorefrontAnalytics.tsx';
import { publishCart } from './state.ts';

type Attempt = components['schemas']['CheckoutAttemptView'];
type ShippingOption = components['schemas']['ShippingOptionView'];
type ShippingPage = components['schemas']['ShippingOptionPage'];
type OrderResult = components['schemas']['CheckoutOrderResult'];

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
  const [order, setOrder] = useState<OrderResult>();
  const orderKeys = useRef(new Map<string, string>());

  async function load() {
    const checkoutResponse = await fetch('/api/checkout/' + encodeURIComponent(id) + '/', {
      cache: 'no-store',
    });
    if (!checkoutResponse.ok) throw new Error('checkout');
    const next = (await checkoutResponse.json()) as Attempt;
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
      if (!optionResponse.ok) throw new Error('shipping-options');
      setOptions(((await optionResponse.json()) as ShippingPage).items);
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
      setError('ثبت سفارش انجام نشد. قیمت و موجودی را دوباره بررسی کنید.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void load().catch(() => setError('اطلاعات فرایند خرید پیدا نشد.'));
  }, [id]);

  if (!attempt)
    return (
      <div>
        <p role="status">{error || 'در حال دریافت اطلاعات خرید…'}</p>
        {error && (
          <button
            type="button"
            onClick={() =>
              void load().catch(() => setError('دریافت اطلاعات انجام نشد؛ دوباره تلاش کنید.'))
            }
          >
            تلاش دوباره
          </button>
        )}
      </div>
    );
  if (order)
    return (
      <section className="checkout-summary">
        <PurchaseProgress active="delivery" />
        <div className="ui-feedback ui-feedback--success">
          <h1>سفارش ثبت شد</h1>
          <p>
            شماره سفارش: <strong>{order.orderNumber}</strong>
          </p>
          <p>سفارش در انتظار تکمیل پرداخت است.</p>
          <a className="ui-button" href="/account">
            مشاهده سفارش‌های من
          </a>
        </div>
      </section>
    );
  return (
    <section className="checkout-summary" aria-labelledby="checkout-summary-title" aria-busy={busy}>
      <PurchaseProgress active="delivery" />
      {error && (
        <div role="alert" className="ui-feedback ui-feedback--warning">
          <p>{error}</p>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void load()
                .then(() => setError(''))
                .catch(() => setError('دریافت اطلاعات انجام نشد؛ دوباره تلاش کنید.'))
            }
          >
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
          ارسال <strong>{toman(attempt.quote.shippingIrr)}</strong>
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
                      body: JSON.stringify({ rateId: option.rateId }),
                    })
                      .then(async (response) => {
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
                      {toman(option.amountIrr)} · {option.etaMinDays} تا {option.etaMaxDays} روز
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="ui-feedback ui-feedback--warning">
              برای این آدرس روش ارسال فعالی تعریف نشده است.
            </div>
          )}
        </section>
      ) : (
        <div className="ui-feedback ui-feedback--success">
          روش ارسال: <b>{attempt.quote.shippingMethodName}</b>
          {attempt.quote.shippingMethodDescription && (
            <span className="checkout-summary__selected-shipping-description">
              {' · ' + attempt.quote.shippingMethodDescription}
            </span>
          )}
          {attempt.quote.shippingEtaMinDays !== null &&
            attempt.quote.shippingEtaMaxDays !== null &&
            ' · ' +
              attempt.quote.shippingEtaMinDays +
              ' تا ' +
              attempt.quote.shippingEtaMaxDays +
              ' روز'}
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
