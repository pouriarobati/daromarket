'use client';

import { useState } from 'react';
import {
  addSku,
  setQuantity,
  removeItem,
  loadCartSnapshot,
  StorefrontCommerceError,
} from './client.ts';
import { useCart } from './useCart.ts';
import { useStorefrontFeatures } from '../config/FeatureFlags.tsx';
import { trackStorefrontEvent } from '../analytics/StorefrontAnalytics.tsx';

export function AddToCart({
  skuId,
  productId,
  disabled,
  compact = false,
  compactLabel = 'افزودن',
}: {
  skuId: string;
  productId: string;
  disabled: boolean;
  compact?: boolean;
  compactLabel?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const cart = useCart();
  const features = useStorefrontFeatures();
  const item = cart?.items.find((line) => line.skuId === skuId);

  async function changeQuantity(next: number) {
    if (!cart || !item) return;
    setBusy(true);
    setMessage('');
    try {
      if (next === 0) await removeItem(item.id, cart.version);
      else await setQuantity(item.id, next, cart.version);
    } catch (error) {
      setMessage(
        error instanceof StorefrontCommerceError && error.code === 'InventoryUnavailable'
          ? 'موجودی کافی نیست.'
          : 'تعداد تغییر نکرد؛ سبد را بررسی و دوباره تلاش کنید.',
      );
      await loadCartSnapshot(true).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    setBusy(true);
    setMessage('');
    try {
      await addSku(skuId);
      trackStorefrontEvent('add_to_cart', { resourceId: productId, properties: { skuId } });
      setMessage('محصول به سبد خرید اضافه شد.');
    } catch (error) {
      setMessage(
        error instanceof StorefrontCommerceError && error.code === 'InventoryUnavailable'
          ? 'موجودی کافی نیست.'
          : 'افزودن به سبد خرید انجام نشد.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={compact ? 'cart-action cart-action--compact' : 'cart-action'}>
      {item && features.cartQuantityControls ? (
        <div className="cart-quantity" role="group" aria-label="تعداد در سبد">
          <button
            type="button"
            disabled={busy}
            aria-label={item.quantity === 1 ? 'حذف از سبد' : 'کاهش تعداد'}
            onClick={() => void changeQuantity(item.quantity - 1)}
          >
            −
          </button>
          <output aria-live="polite">{new Intl.NumberFormat('fa-IR').format(item.quantity)}</output>
          <button
            type="button"
            disabled={
              disabled ||
              busy ||
              item.quantity >= 999 ||
              BigInt(item.quantity) >= BigInt(item.availableQuantity)
            }
            aria-label="افزایش تعداد"
            onClick={() => void changeQuantity(item.quantity + 1)}
          >
            +
          </button>
        </div>
      ) : (
        <button
          className="cart-action__primary"
          type="button"
          disabled={disabled || busy}
          onClick={() => void add()}
        >
          {busy ? 'در حال افزودن…' : compact ? compactLabel : 'افزودن به سبد خرید'}
        </button>
      )}
      {!compact && (
        <a className="cart-action__secondary" href="/cart">
          مشاهده سبد خرید
        </a>
      )}
      {message && (
        <p className="cart-action__message" role="status" aria-live="polite">
          {message}
        </p>
      )}
    </div>
  );
}
