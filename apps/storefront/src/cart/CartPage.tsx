'use client';

import { useEffect, useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import type { components } from '@daromarket/api-client';
import { readCart, removeItem, setQuantity, StorefrontCommerceError } from './client.ts';
import { PurchaseProgress } from './PurchaseProgress.tsx';
import { trackStorefrontEvent } from '../analytics/StorefrontAnalytics.tsx';
import { ResponsiveMedia } from '../ui/ResponsiveMedia.tsx';
import { publishCart, totalCartQuantity } from './state.ts';
import { Alert, EmptyState, LoadingIndicator } from '../ui/Feedback.tsx';

type Cart = components['schemas']['CartView'];

function toman(irr: string | null): string {
  if (irr === null) return '—';
  return new Intl.NumberFormat('fa-IR').format(BigInt(irr) / 10n) + ' تومان';
}

function issueLabel(issue: components['schemas']['CartIssueCode'] | null): string {
  if (issue === 'insufficient_inventory') return 'موجودی کافی نیست';
  if (issue === 'unpriced') return 'قیمت در دسترس نیست';
  if (issue === 'sku_unavailable') return 'گزینه این محصول در دسترس نیست';
  if (issue === 'product_inactive') return 'محصول در دسترس نیست';
  if (issue === 'in_store_only')
    return 'این محصول دیگر امکان خرید آنلاین ندارد و فقط خرید حضوری است؛ برای ادامه آن را از سبد حذف کنید.';
  return '';
}

function CartHeading({ itemCount }: { itemCount?: number }) {
  return (
    <header className="cart-page__header">
      <div>
        <h1 id="cart-heading">سبد خرید</h1>
        <p>قیمت و موجودی هر بار از اطلاعات فعلی فروشگاه ارزیابی می‌شود.</p>
      </div>
      {itemCount !== undefined && <b>{new Intl.NumberFormat('fa-IR').format(itemCount)} کالا</b>}
    </header>
  );
}

export function CartPage() {
  const [cart, setCart] = useState<Cart>();
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  useEffect(() => {
    void readCart().then(
      ({ cart: value }) => {
        setCart(value);
        publishCart(value);
        trackStorefrontEvent('cart_view', {
          properties: { itemCount: value.items.length, subtotalIrr: value.subtotalIrr },
        });
      },
      () => setError('دریافت سبد خرید انجام نشد.'),
    );
  }, []);

  async function quantity(itemId: string, next: number) {
    if (!cart) return;
    setBusyId(itemId);
    setError('');
    try {
      const value = await setQuantity(itemId, next, cart.version);
      setCart(value);
      publishCart(value);
    } catch (failure) {
      setError(
        failure instanceof StorefrontCommerceError && failure.code === 'PreconditionFailed'
          ? 'سبد خرید تغییر کرده است؛ دوباره تلاش کنید.'
          : 'به‌روزرسانی سبد خرید انجام نشد.',
      );
      const current = await readCart().catch(() => null);
      if (current) {
        setCart(current.cart);
        publishCart(current.cart);
      }
    } finally {
      setBusyId('');
    }
  }

  async function remove(itemId: string, productId: string, skuId: string) {
    if (!cart) return;
    setBusyId(itemId);
    setError('');
    try {
      const value = await removeItem(itemId, cart.version);
      setCart(value);
      publishCart(value);
      trackStorefrontEvent('remove_from_cart', {
        resourceId: productId,
        properties: { skuId },
      });
    } catch {
      setError('حذف محصول از سبد خرید انجام نشد.');
    } finally {
      setBusyId('');
    }
  }

  if (!cart)
    return (
      <section className="cart-page" aria-labelledby="cart-heading">
        <PurchaseProgress active="cart" />
        <CartHeading />
        {error ? (
          <Alert tone="danger" announcement="assertive">
            {error}
          </Alert>
        ) : (
          <LoadingIndicator label="در حال دریافت سبد خرید…" />
        )}
      </section>
    );

  const minimumIrr = BigInt(cart.minimumOrderSubtotalIrr);
  const remainingIrr =
    minimumIrr > BigInt(cart.subtotalIrr) ? minimumIrr - BigInt(cart.subtotalIrr) : 0n;

  return (
    <section
      className="cart-page"
      aria-labelledby="cart-heading"
      aria-busy={Boolean(busyId) || undefined}
    >
      <PurchaseProgress active="cart" />
      <CartHeading itemCount={totalCartQuantity(cart)} />
      {error && (
        <Alert tone="danger" announcement="assertive">
          {error}
        </Alert>
      )}
      {cart.items.length ? (
        <div className="cart-page__layout">
          <ul className="cart-lines">
            {cart.items.map((item) => (
              <li key={item.id} className="cart-line">
                <div className="cart-line__product">
                  <div className="cart-line__media">
                    {item.media ? (
                      <ResponsiveMedia media={item.media} sizes="88px" />
                    ) : (
                      <span className="cart-line__media-placeholder" aria-hidden="true">
                        د
                      </span>
                    )}
                  </div>
                  <div className="cart-line__identity">
                    <h2>{item.title}</h2>
                    {item.issue && <p className="cart-line__issue">{issueLabel(item.issue)}</p>}
                  </div>
                </div>
                <div className="cart-line__actions" aria-busy={busyId === item.id}>
                  <div
                    className="cart-quantity"
                    dir="rtl"
                    role="group"
                    aria-label={`تعداد ${item.title}`}
                  >
                    <button
                      type="button"
                      className="cart-quantity__button"
                      disabled={
                        Boolean(busyId) || item.issue === 'in_store_only' || item.quantity >= 999
                      }
                      aria-label={`اضافه کردن تعداد ${item.title}`}
                      onClick={() => void quantity(item.id, item.quantity + 1)}
                    >
                      <Plus aria-hidden="true" />
                    </button>
                    <output className="cart-quantity__value" aria-live="polite" aria-atomic="true">
                      {new Intl.NumberFormat('fa-IR').format(item.quantity)}
                    </output>
                    <button
                      type="button"
                      className={
                        item.quantity === 1 || item.issue === 'in_store_only'
                          ? 'cart-quantity__button cart-quantity__button--remove'
                          : 'cart-quantity__button'
                      }
                      disabled={Boolean(busyId)}
                      aria-label={
                        item.quantity === 1 || item.issue === 'in_store_only'
                          ? `حذف ${item.title} از سبد خرید`
                          : `کم کردن تعداد ${item.title}`
                      }
                      onClick={() =>
                        item.quantity === 1 || item.issue === 'in_store_only'
                          ? void remove(item.id, item.productId, item.skuId)
                          : void quantity(item.id, item.quantity - 1)
                      }
                    >
                      {item.quantity === 1 || item.issue === 'in_store_only' ? (
                        <Trash2 aria-hidden="true" />
                      ) : (
                        <Minus aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <strong>{toman(item.lineSubtotalIrr)}</strong>
                  {busyId === item.id && (
                    <span className="cart-line__busy" role="status">
                      در حال به‌روزرسانی…
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <aside className="cart-summary">
            <div className="cart-summary__heading">
              <h2>خلاصه سفارش</h2>
              <span>{new Intl.NumberFormat('fa-IR').format(totalCartQuantity(cart))} کالا</span>
            </div>
            <div className="cart-summary__total">
              <span>جمع کالاها</span>
              <strong>{toman(cart.subtotalIrr)}</strong>
            </div>
            {minimumIrr > 0n && (
              <div
                className={
                  remainingIrr > 0n
                    ? 'cart-summary__minimum cart-summary__minimum--pending'
                    : 'cart-summary__minimum'
                }
                role="status"
              >
                <p>
                  حداقل مبلغ خرید: <strong>{toman(cart.minimumOrderSubtotalIrr)}</strong>
                </p>
                {remainingIrr > 0n && (
                  <p>
                    برای ادامه خرید، <strong>{toman(remainingIrr.toString())}</strong> دیگر به سبد
                    اضافه کنید.
                  </p>
                )}
              </div>
            )}
            <p className="cart-summary__shipping">هزینه و زمان ارسال در مرحله بعد مشخص می‌شود.</p>
            {cart.issues.length ? (
              <p className="cart-line__issue">برای ادامه، خطاهای سبد خرید را برطرف کنید.</p>
            ) : remainingIrr > 0n ? (
              <button className="ui-button" type="button" disabled>
                حداقل مبلغ خرید تکمیل نشده
              </button>
            ) : (
              <a className="ui-button" href="/checkout">
                ادامه فرایند خرید
              </a>
            )}
          </aside>
        </div>
      ) : (
        <EmptyState
          title="سبد خرید خالی است"
          action={
            <a className="ui-button" href="/search">
              مشاهده محصولات
            </a>
          }
        >
          <p>برای ادامه خرید، یک محصول به سبد اضافه کنید.</p>
        </EmptyState>
      )}
    </section>
  );
}
