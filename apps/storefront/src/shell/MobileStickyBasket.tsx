'use client';

import { useEffect } from 'react';
import { ArrowLeft, ShoppingBag } from 'lucide-react';
import { hydrateCartState, totalCartQuantity, useCartState } from '../cart/state.ts';

const formatter = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 });

function isShoppingJourney(path: string | undefined): boolean {
  if (!path) return false;
  return (
    path === '/' ||
    path === '/categories' ||
    path === '/search' ||
    path.startsWith('/search?') ||
    path.startsWith('/category/') ||
    path.startsWith('/product-category/') ||
    path.startsWith('/brand/') ||
    // PDP already owns a fixed mobile purchase action; a second bar would overlap it.
    path.startsWith('/collection/') ||
    path.startsWith('/landing/')
  );
}

export function MobileStickyBasket({ currentPath }: { currentPath?: string | undefined }) {
  const { cart, hydrated } = useCartState();

  useEffect(() => {
    if (isShoppingJourney(currentPath)) void hydrateCartState().catch(() => undefined);
  }, [currentPath]);

  // No cached money or optimistic item count: only show the server-authoritative cart.
  // Checkout, Cart, Account and modal-only flows retain their own purchase controls.
  if (!isShoppingJourney(currentPath) || !hydrated || !cart) return null;
  const quantity = totalCartQuantity(cart);
  if (quantity <= 0) return null;

  return (
    <aside className="shell-mobile-basket" aria-label="خلاصه سبد خرید">
      <div className="shell-mobile-basket__details">
        <span className="shell-mobile-basket__icon" aria-hidden="true">
          <ShoppingBag />
        </span>
        <div className="shell-mobile-basket__summary">
          <span>{formatter.format(quantity)} کالا در سبد</span>
          <strong>{formatter.format(BigInt(cart.subtotalIrr) / 10n)} تومان</strong>
        </div>
      </div>
      <a href="/cart" className="shell-mobile-basket__action">
        <span>{cart.issues.length ? 'بررسی سبد' : 'مشاهده سبد'}</span>
        <ArrowLeft aria-hidden="true" />
      </a>
    </aside>
  );
}
