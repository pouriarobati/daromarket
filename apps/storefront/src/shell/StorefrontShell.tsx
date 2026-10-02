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

function Navigation({ currentPath, label }: { currentPath?: string | undefined; label: string }) {
  return (
    <nav aria-label={label}>
      <ul className="shell-links" role="list">
        <li>
          <a href="/" aria-current={currentPath === '/' ? 'page' : undefined}>
            خانه
          </a>
        </li>
        <li>
          <a
            href="/cart"
            aria-current={
              currentPath === '/cart' || currentPath === '/checkout' ? 'page' : undefined
            }
          >
            سبد خرید
          </a>
        </li>
        <li>
          <a
            href="/account"
            aria-current={
              currentPath === '/account' || currentPath === '/login' ? 'page' : undefined
            }
          >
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

          <div className="shell-header__nav">
            <Navigation label="راهبری اصلی" currentPath={currentPath} />
          </div>
          <div className="shell-mobile-actions">
            <a
              className="shell-mobile-actions__cart"
              href="/cart"
              aria-label="سبد خرید"
              aria-current={currentPath === '/cart' ? 'page' : undefined}
            >
              سبد
            </a>
            <details className="shell-mobile-menu">
              <summary aria-label="باز کردن منوی اصلی">منو</summary>
              <nav aria-label="منوی موبایل">
                <a href="/" aria-current={currentPath === '/' ? 'page' : undefined}>
                  خانه
                </a>
                <a href="/search" aria-current={currentPath === '/search' ? 'page' : undefined}>
                  جستجو
                </a>
                <a
                  href="/account"
                  aria-current={
                    currentPath === '/account' || currentPath === '/login' ? 'page' : undefined
                  }
                >
                  حساب کاربری
                </a>
              </nav>
            </details>
          </div>
        </div>
      </header>

      <StorefrontAnalytics currentPath={currentPath} />

      <main id="main-content" tabIndex={-1} className="ui-container shell-main">
        {children}
      </main>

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
          <Navigation label="راهبری پایین صفحه" currentPath={currentPath} />
        </div>
      </footer>
    </div>
  );
}
