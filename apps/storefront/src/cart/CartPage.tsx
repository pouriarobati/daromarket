'use client';

import { useEffect, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { readCart, removeItem, setQuantity, StorefrontCommerceError } from './client.ts';
import { PurchaseProgress } from './PurchaseProgress.tsx';
import { trackStorefrontEvent } from '../analytics/StorefrontAnalytics.tsx';
import { ResponsiveMedia } from '../ui/ResponsiveMedia.tsx';
import { publishCart, totalCartQuantity } from './state.ts';

type Cart = components['schemas']['CartView'];

function toman(irr: string | null): string {
  if (irr === null) return '—';
  return new Intl.NumberFormat('fa-IR').format(BigInt(irr) / 10n) + ' تومان';
}

function issueLabel(issue: components['schemas']['CartIssueCode'] | null): string {
  if (issue === 'insufficient_inventory') return 'موجودی کافی نیست';
  if (issue === 'unpriced') return 'قیمت در دسترس نیست';
  if (issue === 'sku_unavailable') return 'SKU در دسترس نیست';
  if (issue === 'product_inactive') return 'محصول در دسترس نیست';
  return '';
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

  if (!cart) return <p role="status">{error || 'در حال دریافت سبد خرید…'}</p>;

  return (
    <section className="cart-page" aria-labelledby="cart-heading">
      <PurchaseProgress active="cart" />
      <header className="cart-page__header">
        <div>
          <h1 id="cart-heading">سبد خرید</h1>
          <p>قیمت و موجودی هر بار از اطلاعات فعلی فروشگاه ارزیابی می‌شود.</p>
        </div>
        <b>{new Intl.NumberFormat('fa-IR').format(totalCartQuantity(cart))} کالا</b>
      </header>
      {error && <p role="alert">{error}</p>}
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
                <div className="cart-line__actions">
                  <label>
                    تعداد
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={item.quantity}
                      disabled={busyId === item.id}
                      onChange={(event) => {
                        const next = Number(event.target.value);
                        if (Number.isInteger(next) && next >= 1 && next <= 999)
                          void quantity(item.id, next);
                      }}
                    />
                  </label>
                  <strong>{toman(item.lineSubtotalIrr)}</strong>
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void remove(item.id, item.productId, item.skuId)}
                  >
                    حذف
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <aside className="cart-summary">
            <h2>خلاصه سفارش</h2>
            <p>
              جمع کالاها <strong>{toman(cart.subtotalIrr)}</strong>
            </p>
            {cart.issues.length ? (
              <p className="cart-line__issue">برای ادامه، خطاهای سبد خرید را برطرف کنید.</p>
            ) : (
              <a className="ui-button" href="/checkout">
                ادامه فرایند خرید
              </a>
            )}
          </aside>
        </div>
      ) : (
        <div className="empty-state">
          <h2>سبد خرید خالی است</h2>
          <a href="/search">مشاهده محصولات</a>
        </div>
      )}
    </section>
  );
}
