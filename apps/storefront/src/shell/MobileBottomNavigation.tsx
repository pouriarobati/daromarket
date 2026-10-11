'use client';

import { useEffect } from 'react';
import { BookOpenText, LayoutGrid, ShoppingCart, UserRound } from 'lucide-react';
import { hydrateCartState, totalCartQuantity, useCartState } from '../cart/state.ts';

function compactCount(count: number): string {
  return count > 99 ? '۹۹+' : new Intl.NumberFormat('fa-IR').format(count);
}

export function MobileBottomNavigation({ currentPath }: { currentPath?: string | undefined }) {
  const { cart } = useCartState();
  const count = totalCartQuantity(cart);

  useEffect(() => {
    void hydrateCartState().catch(() => undefined);
  }, []);

  const isCategory = currentPath === '/categories' || currentPath?.startsWith('/category/');
  const isCart = currentPath === '/cart' || currentPath?.startsWith('/checkout');
  const isBlog = currentPath === '/blog' || currentPath?.startsWith('/blog/');
  const isAccount = currentPath === '/account' || currentPath === '/login';

  return (
    <nav className="shell-mobile-nav" aria-label="ناوبری اصلی موبایل">
      <svg
        className="shell-mobile-nav__surface"
        viewBox="0 0 390 118"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M0 35H123C143 35 148 28 158 16C169 4 181 0 195 0C209 0 221 4 232 16C242 28 247 35 267 35H390V118H0Z"
          fill="var(--color-surface)"
          stroke="var(--color-border)"
          strokeWidth="0.8"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <a
        href="/categories"
        aria-current={isCategory ? 'page' : undefined}
        className="shell-mobile-nav__item"
      >
        <LayoutGrid aria-hidden="true" />
        <span>دسته‌بندی‌ها</span>
      </a>
      <a
        href="/cart"
        className="shell-mobile-nav__item shell-mobile-nav__cart"
        aria-current={isCart ? 'page' : undefined}
        aria-label={
          count > 0 ? `سبد خرید، ${new Intl.NumberFormat('fa-IR').format(count)} کالا` : 'سبد خرید'
        }
      >
        <span className="shell-mobile-nav__icon">
          <ShoppingCart aria-hidden="true" />
          {count > 0 && (
            <b className="shell-mobile-nav__badge" aria-hidden="true">
              {compactCount(count)}
            </b>
          )}
        </span>
        <span>سبد خرید</span>
      </a>
      <a
        href="/"
        className="shell-mobile-nav__item shell-mobile-nav__home"
        aria-current={currentPath === '/' ? 'page' : undefined}
        aria-label="دارومارکت، صفحه اصلی"
      >
        <span className="shell-mobile-nav__brand">
          <img
            src="/brand/daromarket-emblem-small.svg"
            width="56"
            height="56"
            alt=""
            aria-hidden="true"
          />
        </span>
        <span>دارومارکت</span>
        {currentPath === '/' && (
          <span className="shell-mobile-nav__active-dot" aria-hidden="true" />
        )}
      </a>
      <a href="/blog" aria-current={isBlog ? 'page' : undefined} className="shell-mobile-nav__item">
        <BookOpenText aria-hidden="true" />
        <span>بلاگ</span>
      </a>
      <a
        href="/account"
        aria-current={isAccount ? 'page' : undefined}
        className="shell-mobile-nav__item"
      >
        <UserRound aria-hidden="true" />
        <span>پروفایل</span>
      </a>
    </nav>
  );
}
