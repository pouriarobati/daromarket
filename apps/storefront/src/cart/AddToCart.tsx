'use client';

import { useState } from 'react';
import { addSku, StorefrontCommerceError } from './client.ts';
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
      <button
        className="cart-action__primary"
        type="button"
        disabled={disabled || busy}
        onClick={() => void add()}
      >
        {busy ? 'در حال افزودن…' : compact ? compactLabel : 'افزودن به سبد خرید'}
      </button>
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
