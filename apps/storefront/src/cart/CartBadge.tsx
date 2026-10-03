'use client';

import { useEffect } from 'react';
import { useCart } from './useCart.ts';
import { loadCartSnapshot } from './client.ts';

export function CartBadge() {
  const cart = useCart();
  useEffect(() => {
    const refresh = () => {
      void loadCartSnapshot(true).catch(() => undefined);
    };
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, []);
  const count = cart?.items.reduce((total, item) => total + item.quantity, 0) ?? 0;
  return count ? (
    <span className="cart-badge" aria-label={`${count} کالا در سبد`} aria-live="polite">
      {new Intl.NumberFormat('fa-IR').format(count)}
    </span>
  ) : null;
}
