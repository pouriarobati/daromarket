'use client';

import { useEffect, useRef, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { PurchaseProgress } from './PurchaseProgress.tsx';
import { trackStorefrontEvent } from '../analytics/StorefrontAnalytics.tsx';
import { publishCart } from './state.ts';
import { readCart } from './client.ts';
import {
  readOperation,
  saveOperation,
  clearOperation,
  prepareOperation,
  responseError,
  CheckoutResponseError,
} from './checkout-operation.ts';
import {
  ORDER_REQUEST_TIMEOUT_MS,
  readCheckoutOrRecoveredOrder,
  recoverCommittedOrder,
} from './checkout-loading.ts';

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
  const [notice, setNotice] = useState('');
  const refreshLock = useRef(false);
  const [order, setOrder] = useState<OrderResult | OrderRecovery>();
  const mutationLock = useRef(false);
  const [orderPending, setOrderPending] = useState(false);
  const [freshCart, setFreshCart] = useState<components['schemas']['CartView']>();
  const [paymentPending, setPaymentPending] = useState(false);
  const [paymentRedirect, setPaymentRedirect] = useState<string | null>(null);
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

  function trustedRedirect(value: string): string {
    if (
      value.startsWith('/local-payment/' + id + '?attempt=') &&
      /^\/local-payment\/[0-9a-f-]{36}\?attempt=[0-9a-f-]{36}$/i.test(value)
    )
      return value;
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
      throw new Error('redirect');
    if (
      url.origin === 'https://gateway.zibal.ir' &&
      /^\/start\/[1-9][0-9]{0,15}$/.test(url.pathname)
    )
      return url.toString();
    if (
      (url.hostname === 'uatweb.mydigipay.info' ||
        /^[a-z0-9.-]+\.mydigipay\.com$/.test(url.hostname)) &&
      url.pathname.startsWith('/web-pay/')
    )
      return url.toString();
    throw new Error('redirect');
  }

  async function recoverPayment(): Promise<boolean> {
    const response = await fetch('/api/checkout/' + encodeURIComponent(id) + '/payment-result/', {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw await responseError(response);
    const value = (await response.json()) as components['schemas']['CheckoutPaymentRecovery'];
    const pending =
      value.attemptState !== null &&
      !['failed', 'cancelled', 'expired'].includes(value.attemptState);
    const terminal =
      value.orderStatus === 'cancelled' ||
      ['paid', 'refunded', 'refund_pending'].includes(value.paymentStatus);
    setPaymentPending(pending || terminal);
    setPaymentRedirect(value.redirectUrl ? trustedRedirect(value.redirectUrl) : null);
    if (terminal || (value.attemptState !== null && !pending)) clearOperation('payment:' + id);
    if (terminal) await recoverOrder();
    return pending || terminal;
  }

  async function startPayment(provider: 'zibal' | 'digipay' | 'local') {
    if (mutationLock.current) return;
    mutationLock.current = true;
    const setProviderBusy =
      provider === 'zibal' ? setZibalBusy : provider === 'digipay' ? setDigipayBusy : setLocalBusy;
    const setProviderError =
      provider === 'zibal'
        ? setZibalError
        : provider === 'digipay'
          ? setDigipayError
          : setLocalPaymentError;
    setProviderBusy(true);
    setProviderError('');
    try {
      // Reconcile before every user-initiated POST, including a refreshed page.
      if (await recoverPayment()) {
        setProviderError(
          'نتیجه پرداخت قبلی را پیگیری کنید یا از لینک ادامه همان پرداخت استفاده کنید.',
        );
        return;
      }
      const scope = 'payment:' + id;
      const previous = readOperation(scope);
      if (previous?.pending) {
        saveOperation(scope, { ...previous, pending: false });
        setProviderError(
          'پرداخت ثبت‌شده‌ای پیدا نشد؛ برای تلاش مجدد همان عملیات، دوباره دکمه پرداخت را بزنید.',
        );
        return;
      }
      const body = provider === 'local' ? JSON.stringify({ scenario: localScenario }) : '{}';
      if (previous && (previous.version !== provider || previous.body !== body)) {
        setProviderError('برای پیگیری درخواست قبلی، همان روش و سناریوی پرداخت را انتخاب کنید.');
        return;
      }
      const operation = prepareOperation(scope, body, provider);
      saveOperation(scope, { ...operation, pending: true });
      setPaymentPending(true);
      const response = await fetch(
        '/api/' + provider + '-payment/' + encodeURIComponent(id) + '/start/',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'idempotency-key': operation.key },
          body: operation.body,
          cache: 'no-store',
          signal: AbortSignal.timeout(ORDER_REQUEST_TIMEOUT_MS),
        },
      );
      if (!response.ok) throw await responseError(response);
      const payload = (await response.json()) as { redirectUrl: string };
      const redirect = trustedRedirect(payload.redirectUrl);
      setPaymentRedirect(redirect);
      window.location.assign(redirect);
    } catch (failure) {
      setProviderError(
        failure instanceof CheckoutResponseError
          ? failure.message
          : 'نتیجه اتصال مشخص نیست؛ ابتدا وضعیت پرداخت قبلی را بررسی کنید.',
      );
      try {
        await recoverPayment();
      } catch {
        setPaymentPending(true);
      }
    } finally {
      setProviderBusy(false);
      mutationLock.current = false;
    }
  }

  function acceptRecoveredOrder(recovered: OrderRecovery) {
    setOrder(recovered);
    clearOperation('order:' + id);
    setOrderPending(false);
    publishCart(null);
    trackStorefrontEvent('checkout_step', {
      resourceId: recovered.id,
      dedupeKey: 'funnel:' + recovered.id + ':order_created',
      properties: { step: 'order_created', totalIrr: recovered.totalIrr },
    });
  }

  async function recoverOrder(): Promise<boolean> {
    const recovered = await recoverCommittedOrder(id);
    if (!recovered) return false;
    acceptRecoveredOrder(recovered);
    return true;
  }

  async function refreshQuote(previous: Attempt): Promise<Attempt> {
    if (refreshLock.current) return previous;
    refreshLock.current = true;
    try {
      const response = await fetch('/api/checkout/' + encodeURIComponent(id) + '/refresh/', {
        method: 'POST',
        cache: 'no-store',
        signal: AbortSignal.timeout(20_000),
        headers: {
          'content-type': 'application/json',
          'if-match': '"v' + previous.version + '"',
          'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
        },
        body: '{}',
      });
      if (!response.ok) throw await responseError(response);
      let next = (await response.json()) as Attempt;
      // Preserve the selected method only after a fresh authoritative shipping quote.
      // This mutates a preview, never creates an order or starts a payment.
      if (previous.quote.shippingMethodCode) {
        const optionsResponse = await fetch(
          '/api/checkout/' + encodeURIComponent(id) + '/shipping-options/',
          { cache: 'no-store', signal: AbortSignal.timeout(20_000) },
        );
        if (!optionsResponse.ok) throw await responseError(optionsResponse);
        const available = ((await optionsResponse.json()) as ShippingPage).items;
        const selected = available.find(
          (option) => option.code === previous.quote.shippingMethodCode,
        );
        if (selected) {
          const selection = await fetch(
            '/api/checkout/' + encodeURIComponent(id) + '/shipping-selection/',
            {
              method: 'POST',
              signal: AbortSignal.timeout(20_000),
              headers: {
                'content-type': 'application/json',
                'if-match': '"v' + next.version + '"',
                'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
              },
              body: JSON.stringify({
                rateId: selected.rateId,
                quotedAmountIrr: selected.amountIrr,
              }),
            },
          );
          if (!selection.ok) throw await responseError(selection);
          const reread = await readCheckoutOrRecoveredOrder(id);
          if (reread.kind === 'recovered-order') {
            acceptRecoveredOrder(reread.value);
            return next;
          }
          next = reread.value;
        }
      }
      clearOperation('order:' + id);
      setOrderPending(false);
      setFreshCart(undefined);
      setAttempt(next);
      setNotice(
        'قیمت کالاها و هزینه ارسال به‌روز شد؛ مبلغ فعلی را بررسی و سپس سفارش را تأیید کنید.' +
          (next.quote.status === 'delivery_unresolved' ? ' روش ارسال را انتخاب کنید.' : ''),
      );
      return next;
    } finally {
      refreshLock.current = false;
    }
  }

  async function load() {
    setError('');
    setOrderPending(readOperation('order:' + id)?.pending ?? false);
    setOptions([]);
    const initial = await readCheckoutOrRecoveredOrder(id);
    if (initial.kind === 'recovered-order') {
      acceptRecoveredOrder(initial.value);
      return;
    }
    let next = initial.value;
    if (
      next.state === 'open' &&
      Date.parse(next.quote.expiresAt) <= Date.now() &&
      !readOperation('order:' + id)?.pending
    ) {
      next = await refreshQuote(next);
    }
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
            'این روش ارسال برای نشانی فعلی قابل استفاده نیست؛ روش دیگری انتخاب کنید یا با پشتیبانی تماس بگیرید.',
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

  async function recoverOrderRequest() {
    if (await recoverOrder()) return;
    // No automatic mutation replay, even if the read found no committed order.
    const previous = readOperation('order:' + id);
    if (previous) saveOperation('order:' + id, { ...previous, pending: false });
    setOrderPending(false);
    await load();
    setError(
      'سفارش ثبت‌شده‌ای پیدا نشد؛ اطلاعات را بررسی کنید و در صورت تمایل دوباره ثبت سفارش را بزنید.',
    );
  }

  async function reviewFreshCart() {
    const current = (await readCart()).cart;
    publishCart(current);
    setFreshCart(current);
  }

  async function placeOrder() {
    if (mutationLock.current || !attempt || attempt.quote.status !== 'ready') return;
    mutationLock.current = true;
    setBusy(true);
    setError('');
    try {
      if (readOperation('order:' + id)?.pending) {
        await recoverOrderRequest();
        return;
      }
      // Recover first: a previous tab may already have committed this checkout.
      if (await recoverOrder()) return;
      const latest = await readCheckoutOrRecoveredOrder(id);
      if (latest.kind === 'recovered-order') {
        acceptRecoveredOrder(latest.value);
        return;
      }
      const current = (await readCart()).cart;
      publishCart(current);
      if (current.issues.length || !current.items.length) {
        setFreshCart(current);
        setError(
          'سبد یا قیمت کالاها تغییر کرده است. اطلاعات تازه در زیر آمده؛ برای محاسبه مجدد ارسال از سبد خرید ادامه دهید.',
        );
        return;
      }
      if (
        current.quoteFingerprint !== latest.value.quote.quoteFingerprint ||
        Date.parse(latest.value.quote.expiresAt) <= Date.now()
      ) {
        await refreshQuote(latest.value);
        await load();
        return;
      }
      if (
        latest.value.version !== attempt.version ||
        latest.value.quote.status !== 'ready' ||
        latest.value.quote.totalIrr !== attempt.quote.totalIrr
      ) {
        await load();
        setError('اطلاعات خرید به‌روز شد؛ مبلغ و روش ارسال را بررسی و دوباره تأیید کنید.');
        return;
      }
      const operation = prepareOperation(
        'order:' + id,
        JSON.stringify({ quoteFingerprint: attempt.quote.quoteFingerprint }),
        attempt.version,
      );
      saveOperation('order:' + id, { ...operation, pending: true });
      setOrderPending(true);
      const response = await fetch('/api/checkout/' + encodeURIComponent(id) + '/order/', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'if-match': '"v' + operation.version + '"',
          'idempotency-key': operation.key,
        },
        body: operation.body,
        signal: AbortSignal.timeout(ORDER_REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) throw await responseError(response);
      const created = (await response.json()) as OrderResult;
      setOrder(created);
      clearOperation('order:' + id);
      setOrderPending(false);
      void recoverOrder().catch(() => {});
      publishCart(null);
      trackStorefrontEvent('checkout_step', {
        resourceId: created.orderId,
        dedupeKey: 'funnel:' + created.orderId + ':order_created',
        properties: { step: 'order_created', totalIrr: created.totalIrr },
      });
    } catch (failure) {
      try {
        if (await recoverOrder()) return;
      } catch {
        /* Keep the pending operation until recovery succeeds. */
      }
      if (
        failure instanceof CheckoutResponseError &&
        failure.status < 500 &&
        failure.status !== 408 &&
        !['RequestInProgress', 'IdempotencyConflict'].includes(failure.code)
      ) {
        clearOperation('order:' + id);
        setOrderPending(false);
        if (failure.reason === 'CheckoutQuoteExpired' || failure.status === 412) {
          try {
            const latest = await readCheckoutOrRecoveredOrder(id);
            if (latest.kind === 'recovered-order') {
              acceptRecoveredOrder(latest.value);
              return;
            }
            const current = (await readCart()).cart;
            publishCart(current);
            if (current.items.length && !current.issues.length) {
              await refreshQuote(latest.value);
              await load();
              return;
            }
          } catch (refreshFailure) {
            setError(
              refreshFailure instanceof CheckoutResponseError
                ? refreshFailure.message
                : 'به‌روزرسانی قیمت و ارسال انجام نشد؛ اطلاعات خرید را دوباره دریافت کنید.',
            );
            return;
          }
        }
        if (
          failure.status === 412 ||
          failure.reason === 'CartHasIssues' ||
          failure.code === 'InventoryUnavailable'
        ) {
          try {
            await reviewFreshCart();
          } catch {
            /* The previous snapshot stays visible; do not silently accept it. */
          }
        }
        try {
          await load();
        } catch {
          /* Preserve the original reason. */
        }
        setError(failure.message);
      } else
        setError(
          failure instanceof CheckoutResponseError
            ? failure.message
            : 'نتیجه ثبت سفارش مشخص نیست. ابتدا دکمه بررسی نتیجه سفارش را بزنید؛ درخواست جدیدی خودکار ارسال نمی‌شود.',
        );
    } finally {
      setBusy(false);
      mutationLock.current = false;
    }
  }

  function showLoadError(reason: unknown) {
    if (reason instanceof CheckoutResponseError) {
      setError(reason.message);
      return;
    }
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
    try {
      const previous = readOperation('payment:' + id);
      if (previous) {
        setPaymentPending(previous.pending);
        if (previous.version === 'local')
          setLocalScenario((JSON.parse(previous.body) as { scenario: string }).scenario);
        void recoverPayment().catch(() => setPaymentPending(true));
      }
    } catch {
      setPaymentPending(true);
    }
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
                disabled={digipayBusy || zibalBusy || localBusy || paymentPending}
                onClick={() => void startPayment('digipay')}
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
                disabled={digipayBusy || zibalBusy || localBusy || paymentPending}
                onClick={() => void startPayment('zibal')}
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
                disabled={digipayBusy || zibalBusy || localBusy || paymentPending}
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
                disabled={digipayBusy || zibalBusy || localBusy || paymentPending}
                onClick={() => void startPayment('local')}
              >
                {localBusy ? 'در حال آماده‌سازی…' : 'انتقال به درگاه تست'}
              </button>
              {localPaymentError && <p role="alert">{localPaymentError}</p>}
            </section>
          )}
          {paymentRedirect && (
            <a className="ui-button" href={paymentRedirect}>
              ادامه همان پرداخت
            </a>
          )}
          {paymentPending && (
            <p role="status">پرداخت قبلی نیاز به پیگیری دارد؛ آغاز پرداخت جدید متوقف شده است.</p>
          )}
          <button
            className="ui-button"
            type="button"
            onClick={() =>
              void Promise.all([recoverOrder(), recoverPayment()]).catch(() =>
                setError('به‌روزرسانی وضعیت سفارش انجام نشد.'),
              )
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
      {orderPending && (
        <div role="status">
          <p>نتیجه درخواست قبلی باید بررسی شود.</p>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void recoverOrderRequest().catch(() =>
                setError('بازیابی نتیجه انجام نشد؛ دوباره وضعیت را بررسی کنید.'),
              )
            }
          >
            بررسی نتیجه سفارش
          </button>
        </div>
      )}
      {freshCart && (
        <aside className="ui-feedback" aria-label="سبد به‌روز">
          <h2>اطلاعات تازه سبد خرید</h2>
          <ul>
            {freshCart.items.map((item) => (
              <li key={item.skuId}>
                {item.title} × {item.quantity} — {toman(item.lineSubtotalIrr)}
              </li>
            ))}
          </ul>
          <p>جمع کالاها: {toman(freshCart.subtotalIrr)}</p>
          <a href="/cart">بررسی سبد و محاسبه مجدد ارسال</a>
        </aside>
      )}
      <header>
        <div>
          <span className="checkout-summary__eyebrow">مرحله ۳ از ۳</span>
          <h1 id="checkout-summary-title">ارسال و مرور سفارش</h1>
          <p>اطلاعات تحویل، روش ارسال و مبلغ سفارش را پیش از ثبت نهایی بررسی کنید.</p>
        </div>
        <span className="ui-badge">{quoteStatus(attempt.quote.status)}</span>
      </header>

      {notice && (
        <p className="ui-feedback ui-feedback--success" role="status">
          {notice}
        </p>
      )}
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
                        if (!response.ok) {
                          const failure = await responseError(response);
                          if (response.status === 412) await load();
                          throw failure;
                        }
                        trackStorefrontEvent('checkout_step', {
                          resourceId: id,
                          dedupeKey: 'funnel:' + id + ':shipping_selected',
                          properties: { step: 'shipping_selected', rateId: option.rateId },
                        });
                        await load();
                      })
                      .catch((failure: unknown) =>
                        setError(
                          failure instanceof CheckoutResponseError
                            ? failure.message
                            : 'نتیجه انتخاب ارسال مشخص نیست؛ اطلاعات را دوباره بررسی کنید.',
                        ),
                      )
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
        {attempt.quote.status === 'ready' && !freshCart && !orderPending && (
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
