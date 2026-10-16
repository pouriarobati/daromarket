import type { ReactNode } from 'react';
import { UserRound } from 'lucide-react';
import { StorefrontAnalytics } from '../analytics/StorefrontAnalytics.tsx';
import { StorefrontFooter } from './StorefrontFooter.tsx';
import { HeaderCartAction } from './HeaderCartAction.tsx';
import { HeaderSearch } from './HeaderSearch.tsx';
import { MobileBottomNavigation } from './MobileBottomNavigation.tsx';
import { MobileStickyBasket } from './MobileStickyBasket.tsx';

function DiscoveryNavigation({ currentPath }: { currentPath?: string | undefined }) {
  return (
    <nav className="shell-discovery-nav" aria-label="دسترسی سریع به محصولات و خدمات">
      <a
        href="/categories"
        aria-current={
          currentPath === '/categories' ||
          currentPath?.startsWith('/category/') ||
          currentPath?.startsWith('/product-category/')
            ? 'page'
            : undefined
        }
      >
        دسته‌بندی محصولات
      </a>
      <a href="/search" aria-current={currentPath === '/search' ? 'page' : undefined}>
        همه محصولات
      </a>
      <a href="/search?sort=bestSelling">پرفروش‌ترین‌ها</a>
      <a
        href="/blog"
        aria-current={
          currentPath === '/blog' || currentPath?.startsWith('/blog/') ? 'page' : undefined
        }
      >
        مجله سلامت
      </a>
      <a href="/account#orders">پیگیری سفارش</a>
    </nav>
  );
}

function HeaderActions({ currentPath }: { currentPath?: string | undefined }) {
  return (
    <nav className="shell-actions" aria-label="حساب و خرید">
      <a
        href="/account"
        aria-current={currentPath === '/account' || currentPath === '/login' ? 'page' : undefined}
      >
        <UserRound aria-hidden="true" />
        <span>ورود / حساب</span>
      </a>
      <HeaderCartAction active={currentPath === '/cart' || currentPath === '/checkout'} />
    </nav>
  );
}

export function StorefrontShell({
  children,
  currentPath,
  searchQuery = '',
}: {
  children: ReactNode;
  currentPath?: string | undefined;
  searchQuery?: string | undefined;
}) {
  return (
    <div className="storefront-shell">
      <a className="shell-skip" href="#main-content">
        رفتن به محتوای اصلی
      </a>

      <header className="shell-header">
        <div className="ui-container shell-header__inner">
          <a
            className="shell-brand"
            href="/"
            aria-label="دارومارکت، خانه"
            aria-current={currentPath === '/' ? 'page' : undefined}
          >
            <img
              className="shell-brand__logo"
              src="/brand/approved-horizontal.webp"
              width={920}
              height={255}
              alt=""
              aria-hidden="true"
              fetchPriority="high"
            />
          </a>

          <HeaderSearch initialQuery={searchQuery} />

          <div className="shell-header__actions">
            <HeaderActions currentPath={currentPath} />
          </div>

          <div className="shell-header__nav">
            <DiscoveryNavigation currentPath={currentPath} />
          </div>
        </div>
      </header>

      <StorefrontAnalytics currentPath={currentPath} />

      <main id="main-content" tabIndex={-1} className="ui-container shell-main">
        {children}
      </main>

      <StorefrontFooter />
      <MobileStickyBasket currentPath={currentPath} />
      <MobileBottomNavigation currentPath={currentPath} />
    </div>
  );
}
