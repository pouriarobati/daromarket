'use client';

import { useEffect } from 'react';
import { BookOpenText, LayoutGrid, ShoppingCart, UserRound } from 'lucide-react';
import { hydrateCartState, useCartBadgeCount } from '../cart/state.ts';

function compactCount(count: number): string {
  return count > 99 ? '۹۹+' : new Intl.NumberFormat('fa-IR').format(count);
}

export function MobileBottomNavigation({ currentPath }: { currentPath?: string | undefined }) {
  const count = useCartBadgeCount();

  useEffect(() => {
    void hydrateCartState().catch(() => undefined);
  }, []);

  const isCategory =
    currentPath === '/categories' ||
    currentPath?.startsWith('/category/') ||
    currentPath?.startsWith('/product-category/');
  const isCart = currentPath === '/cart' || currentPath?.startsWith('/checkout');
  const isBlog = currentPath === '/blog' || currentPath?.startsWith('/blog/');
  const isAccount =
    currentPath === '/account' || currentPath?.startsWith('/account/') || currentPath === '/login';

  return (
    <nav className="shell-mobile-nav" aria-label="ناوبری اصلی موبایل">
      <a
        href="/categories"
        aria-current={isCategory ? 'page' : undefined}
        className="shell-mobile-nav__item"
      >
        <span className="shell-mobile-nav__icon">
          <LayoutGrid aria-hidden="true" />
        </span>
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
        <span className="shell-mobile-nav__icon">
          <span className="shell-mobile-nav__brand">
            <img src="/brand/approved-mark.webp" width="56" height="56" alt="" aria-hidden="true" />
          </span>
        </span>
        <span>دارومارکت</span>
      </a>
      <a href="/blog" aria-current={isBlog ? 'page' : undefined} className="shell-mobile-nav__item">
        <span className="shell-mobile-nav__icon">
          <BookOpenText aria-hidden="true" />
        </span>
        <span>بلاگ</span>
      </a>
      <a
        href="/account"
        aria-current={isAccount ? 'page' : undefined}
        className="shell-mobile-nav__item"
      >
        <span className="shell-mobile-nav__icon">
          <UserRound aria-hidden="true" />
        </span>
        <span>پروفایل</span>
      </a>
    </nav>
  );
}
