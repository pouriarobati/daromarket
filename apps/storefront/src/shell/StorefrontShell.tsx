import type { ReactNode } from 'react';
import { StorefrontAnalytics } from '../analytics/StorefrontAnalytics.tsx';

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M3.5 10.5 12 3l8.5 7.5" />
      <path d="M5.5 9.5V21h13V9.5M9.5 21v-6h5v6" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M3 4h2l2.1 10.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.6L20 8H6" />
      <circle cx="9" cy="20" r="1.2" />
      <circle cx="17" cy="20" r="1.2" />
    </svg>
  );
}

function AccountIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 21c.6-4 3.2-6 7-6s6.4 2 7 6" />
    </svg>
  );
}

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
        <AccountIcon />
        <span>ورود / حساب</span>
      </a>
      <a
        href="/cart"
        aria-current={currentPath === '/cart' || currentPath === '/checkout' ? 'page' : undefined}
      >
        <CartIcon />
        <span>سبد خرید</span>
      </a>
    </nav>
  );
}

function MobilePrimaryNavigation({ currentPath }: { currentPath?: string | undefined }) {
  return (
    <nav className="shell-mobile-nav" aria-label="راهبری اصلی موبایل">
      <a href="/" aria-current={currentPath === '/' ? 'page' : undefined}>
        <HomeIcon />
        <span>خانه</span>
      </a>
      <a href="/search" aria-current={currentPath === '/search' ? 'page' : undefined}>
        <SearchIcon />
        <span>جستجو</span>
      </a>
      <a
        href="/cart"
        aria-current={currentPath === '/cart' || currentPath === '/checkout' ? 'page' : undefined}
      >
        <CartIcon />
        <span>سبد</span>
      </a>
      <a
        href="/account"
        aria-current={currentPath === '/account' || currentPath === '/login' ? 'page' : undefined}
      >
        <AccountIcon />
        <span>حساب</span>
      </a>
    </nav>
  );
}

function FooterNavigation({ currentPath }: { currentPath?: string | undefined }) {
  return (
    <nav aria-label="راهبری پایین صفحه">
      <ul className="shell-links" role="list">
        <li>
          <a href="/" aria-current={currentPath === '/' ? 'page' : undefined}>
            خانه
          </a>
        </li>
        <li>
          <a href="/search" aria-current={currentPath === '/search' ? 'page' : undefined}>
            جستجو
          </a>
        </li>
        <li>
          <a href="/cart" aria-current={currentPath === '/cart' ? 'page' : undefined}>
            سبد خرید
          </a>
        </li>
        <li>
          <a href="/account" aria-current={currentPath === '/account' ? 'page' : undefined}>
            حساب کاربری
          </a>
        </li>
      </ul>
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
              <SearchIcon />
            </span>
            <input
              id="storefront-search"
              name="q"
              type="search"
              maxLength={200}
              defaultValue={searchQuery}
              placeholder="محصول، برند یا دسته‌بندی را جستجو کنید"
            />
            <button type="submit">جستجو</button>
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

      <MobilePrimaryNavigation currentPath={currentPath} />

      <footer className="shell-footer">
        <div className="ui-container shell-footer-content">
          <div className="shell-footer__brand">
            <span className="shell-brand__mark" aria-hidden="true">
              د
            </span>
            <div>
              <p>دارومارکت</p>
              <small>نسل جدید تجربه دارومارکت</small>
            </div>
          </div>
          <FooterNavigation currentPath={currentPath} />
        </div>
      </footer>
    </div>
  );
}
