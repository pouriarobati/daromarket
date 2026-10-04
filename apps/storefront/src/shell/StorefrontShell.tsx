import type { ReactNode } from 'react';
import { Search, UserRound } from 'lucide-react';
import { StorefrontAnalytics } from '../analytics/StorefrontAnalytics.tsx';
import { StorefrontFooter } from './StorefrontFooter.tsx';
import { HeaderCartAction } from './HeaderCartAction.tsx';

function DiscoveryNavigation({ currentPath }: { currentPath?: string | undefined }) {
  return (
    <nav className="shell-discovery-nav" aria-label="راهبری محصولات">
      <a href="/" aria-current={currentPath === '/' ? 'page' : undefined}>
        خانه
      </a>
      <a href="/search" aria-current={currentPath === '/search' ? 'page' : undefined}>
        جستجوی محصولات
      </a>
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
          <a className="shell-brand" href="/" aria-label="دارومارکت، خانه">
            <span className="shell-brand__mark" aria-hidden="true">
              د
            </span>
            <span className="shell-brand__text">
              <strong>دارومارکت</strong>
              <small>DAROMARKET</small>
            </span>
          </a>

          <form className="shell-search" role="search" action="/search" method="get">
            <label className="ui-visually-hidden" htmlFor="storefront-search">
              جستجوی محصولات
            </label>
            <span className="shell-search__icon" aria-hidden="true">
              <Search aria-hidden="true" />
            </span>
            <input
              id="storefront-search"
              name="q"
              type="search"
              maxLength={200}
              defaultValue={searchQuery}
              placeholder="محصول، برند یا دسته‌بندی را جستجو کنید"
            />
            <button type="submit" aria-label="جستجو">
              <Search aria-hidden="true" />
              <span>جستجو</span>
            </button>
          </form>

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
    </div>
  );
}
