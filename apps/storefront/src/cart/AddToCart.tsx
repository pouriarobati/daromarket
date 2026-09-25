'use client';

import { useState } from 'react';
import { addSku, StorefrontCommerceError } from './client.ts';

export function AddToCart({ skuId, disabled }: { skuId: string; disabled: boolean }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function add() {
    setBusy(true);
    setMessage('');
    try {
      await addSku(skuId);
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
    <div className="cart-action">
      <button type="button" disabled={disabled || busy} onClick={() => void add()}>
        {busy ? 'در حال افزودن…' : 'افزودن به سبد خرید'}
      </button>
      <a href="/cart">مشاهده سبد خرید</a>
      {message && (
        <p role="status" aria-live="polite">
          {message}
        </p>
      )}
    </div>
  );
}
