import type { ReactNode } from 'react';

function Navigation({ currentPath, label }: { currentPath?: string | undefined; label: string }) {
  return (
    <nav aria-label={label}>
      <ul className="ui-cluster shell-links" role="list">
        <li>
          <a href="/" aria-current={currentPath === '/' ? 'page' : undefined}>
            خانه
          </a>
        </li>
        <li>
          <a href="/#categories">دسته‌بندی‌ها</a>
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
      <header className="shell-header ui-surface">
        <div className="ui-container shell-identity">
          <a className="shell-brand" href="/" aria-label="دارومارکت، خانه">
            دارومارکت
          </a>
          <form className="shell-search" role="search" action="/search" method="get">
            <label htmlFor="storefront-search">جستجوی محصولات</label>
            <div className="shell-search__controls">
              <input
                id="storefront-search"
                name="q"
                type="search"
                maxLength={200}
                defaultValue={searchQuery}
                placeholder="نام محصول، برند یا کد SKU"
              />
              <button type="submit">جستجو</button>
            </div>
          </form>
        </div>
        <div className="shell-navigation">
          <div className="ui-container">
            <Navigation label="راهبری اصلی" currentPath={currentPath} />
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="ui-container shell-main">
        {children}
      </main>
      <footer className="shell-footer ui-surface">
        <div className="ui-container shell-footer-content">
          <p className="ui-type-body-strong">دارومارکت</p>
          <Navigation label="راهبری پایین صفحه" currentPath={currentPath} />
        </div>
      </footer>
    </div>
  );
}
