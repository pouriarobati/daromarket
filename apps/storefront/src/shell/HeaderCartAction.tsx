'use client';

import { useEffect } from 'react';
import { ShoppingCart } from 'lucide-react';
import { hydrateCartState, totalCartQuantity, useCartState } from '../cart/state.ts';

function formatCount(count: number): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(count);
}

function badgeLabel(count: number): string {
  return count > 99 ? '۹۹+' : formatCount(count);
}

export function HeaderCartAction({ active = false }: { active?: boolean }) {
  const { cart } = useCartState();
  const count = totalCartQuantity(cart);

  useEffect(() => {
    void hydrateCartState().catch(() => undefined);
  }, []);

  return (
    <a
      className="shell-actions__cart"
      href="/cart"
      aria-current={active ? 'page' : undefined}
      aria-label={count > 0 ? `سبد خرید، ${formatCount(count)} کالا` : 'سبد خرید'}
    >
      <ShoppingCart aria-hidden="true" />
      <span>سبد خرید</span>
      {count > 0 && (
        <b className="shell-cart-badge" aria-hidden="true">
          {badgeLabel(count)}
        </b>
      )}
    </a>
  );
}
