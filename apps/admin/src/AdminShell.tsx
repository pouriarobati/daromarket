import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';
import { GlobalAdminSearch } from './GlobalAdminSearch.js';
import { NotificationBell } from './NotificationBell.js';

type ShellProps = {
  children: ReactNode;
  capabilities: string[];
  onLogout: () => void;
  failure?: string;
};

type IconName =
  | 'dashboard'
  | 'catalog'
  | 'home'
  | 'analytics'
  | 'orders'
  | 'settings'
  | 'product'
  | 'brand'
  | 'category'
  | 'template'
  | 'collection'
  | 'banner'
  | 'landing'
  | 'review';

type NavItem = { to: string; label: string; capability?: string; icon?: IconName };
type QuickRoute = { to: string; label: string; capabilities?: string[] };

function NavIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    dashboard: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    catalog: (
      <>
        <path d="M4 5.5 12 3l8 2.5v13L12 21l-8-2.5z" />
        <path d="M4 5.5 12 8l8-2.5M12 8v13" />
      </>
    ),
    home: (
      <>
        <path d="m3 11 9-8 9 8" />
        <path d="M5.5 9.5V21h13V9.5M9.5 21v-7h5v7" />
      </>
    ),
    analytics: (
      <>
        <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
      </>
    ),
    orders: (
      <>
        <path d="M4 5h16v15H4zM8 3v4M16 3v4M4 9h16" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21h-4v-.09A1.7 1.7 0 0 0 8.6 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3v-4h.09A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.34-1.88L4.2 6.66l2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3h4v.09A1.7 1.7 0 0 0 15.4 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.16.36.37.68.6 1 .28.38.42.84.4 1.3v1.3a1.7 1.7 0 0 0-1 2.4Z" />
      </>
    ),
    product: (
      <>
        <path d="M5 5h14v14H5z" />
        <path d="M9 5v14M5 10h14" />
      </>
    ),
    brand: (
      <>
        <path d="M4 5h10l6 6-9 9-7-7z" />
        <circle cx="9" cy="10" r="1.2" />
      </>
    ),
    category: (
      <>
        <path d="M4 6h6v5H4zM14 6h6v5h-6zM4 15h6v5H4zM14 15h6v5h-6z" />
      </>
    ),
    template: (
      <>
        <path d="M4 4h16v16H4zM4 9h16M10 9v11" />
      </>
    ),
    collection: (
      <>
        <path d="M5 6h14M5 12h14M5 18h14" />
        <circle cx="3" cy="6" r=".8" />
        <circle cx="3" cy="12" r=".8" />
        <circle cx="3" cy="18" r=".8" />
      </>
    ),
    banner: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="1" />
        <path d="m6 16 4-4 3 3 2-2 3 3" />
        <circle cx="16.5" cy="9" r="1.3" />
      </>
    ),
    landing: (
      <>
        <path d="M4 4h16v16H4zM7 8h10M7 12h6M7 16h8" />
      </>
    ),
    review: (
      <>
        <path d="M4 5h16v12H9l-5 4z" />
        <path d="m12 8 .9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z" />
      </>
    ),
  };
  return (
    <svg
      className="admin-nav__icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

const quickRoutes: QuickRoute[] = [
  { to: '/', label: 'داشبورد' },
  { to: '/catalog/products', label: 'محصولات', capabilities: ['catalog.product.read'] },
  { to: '/catalog/brands', label: 'برندها', capabilities: ['catalog.brand.read'] },
  { to: '/catalog/categories', label: 'کتگوری‌ها', capabilities: ['catalog.category.read'] },
  { to: '/merchandising/home-template', label: 'مدیریت صفحه اصلی', capabilities: ['content.read'] },
  { to: '/merchandising/collections', label: 'پروداکت کالکشن‌ها', capabilities: ['content.read'] },
  {
    to: '/merchandising/rules',
    label: 'Merchandising Rules',
    capabilities: ['merchandising.rules.read'],
  },
  { to: '/merchandising/banners', label: 'مدیریت بنرها', capabilities: ['content.read'] },
  { to: '/merchandising/landings', label: 'مدیریت لندینگ‌ها', capabilities: ['content.read'] },
  { to: '/content/articles', label: 'خواندنی‌ها', capabilities: ['content.read'] },
  { to: '/content/reviews', label: 'نظرات و امتیازها', capabilities: ['content.review'] },
  {
    to: '/analytics',
    label: 'داشبورد آنالیتیکس',
    capabilities: ['catalog.product.read', 'pricing.read', 'inventory.read', 'seo.read'],
  },
  {
    to: '/marketing',
    label: 'داشبورد مارکتینگ',
    capabilities: [
      'catalog.product.read',
      'catalog.brand.read',
      'catalog.category.read',
      'seo.read',
    ],
  },
  { to: '/marketing/promotions', label: 'داروتایم', capabilities: ['promotion.read'] },
  {
    to: '/marketing/feature-flags',
    label: 'Feature Flags & Experiments',
    capabilities: ['feature_flag.read'],
  },
  { to: '/orders', label: 'سفارش‌ها', capabilities: ['order.read'] },
  { to: '/customers', label: 'مشتریان', capabilities: ['customer.read'] },
  { to: '/payments', label: 'پرداخت‌ها', capabilities: ['payment.read'] },
  { to: '/shipments', label: 'ارسال‌ها', capabilities: ['order.read'] },
  { to: '/shipping', label: 'روش‌های ارسال', capabilities: ['order.read'] },
  { to: '/settings/checkout', label: 'حداقل مبلغ خرید', capabilities: ['pricing.read'] },
  {
    to: '/settings/configuration',
    label: 'مرکز تنظیمات و سرویس‌ها',
    capabilities: ['system.config.read'],
  },
  { to: '/inventory/ledger', label: 'Inventory Ledger', capabilities: ['inventory.read'] },
  { to: '/pricing', label: 'Price History & Scheduled Pricing', capabilities: ['pricing.read'] },
  {
    to: '/operations/import-export',
    label: 'Import / Export Center',
    capabilities: ['catalog.product.read'],
  },
  {
    to: '/operations/data-quality',
    label: 'Catalog Data Quality',
    capabilities: ['catalog.product.read'],
  },
  {
    to: '/operations/reconciliation',
    label: 'Reconciliation',
    capabilities: ['order.read', 'payment.read', 'inventory.read'],
  },
  { to: '/seo', label: 'SEO Control Center', capabilities: ['seo.read'] },
  { to: '/operations/audit', label: 'Admin Audit Log', capabilities: ['audit.read'] },
  { to: '/operations/errors', label: 'مرکز پایش خطاها', capabilities: ['audit.read'] },
  { to: '/operations/jobs', label: 'Job Operations', capabilities: ['operations.jobs.read'] },
  { to: '/access', label: 'کاربران و نقش‌ها', capabilities: ['staff.read'] },
  {
    to: '/marketing/sms',
    label: '\u0645\u062f\u06cc\u0631\u06cc\u062a \u067e\u06cc\u0627\u0645\u06a9\u200c\u0647\u0627',
    capabilities: ['content.read'],
  },
  { to: '/notifications', label: 'Admin Notification Center' },
];

const catalog: NavItem[] = [
  {
    to: '/catalog/products',
    label: 'محصولات',
    capability: 'catalog.product.read',
    icon: 'product',
  },
  {
    to: '/catalog/product-presentation',
    label: 'تگ‌ها و لیبل‌های محصول',
    capability: 'catalog.product.read',
    icon: 'product',
  },
  { to: '/catalog/brands', label: 'برندها', capability: 'catalog.brand.read', icon: 'brand' },
  {
    to: '/catalog/categories',
    label: 'کتگوری‌ها',
    capability: 'catalog.category.read',
    icon: 'category',
  },
  {
    to: '/catalog/subcategories/new',
    label: 'ایجاد ساب‌کتگوری',
    capability: 'catalog.category.manage',
    icon: 'category',
  },
];

function MenuLink({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className={({ isActive }) => (isActive ? 'admin-nav__link is-active' : 'admin-nav__link')}
    >
      <span className="admin-nav__link-label">
        {item.icon && <NavIcon name={item.icon} />}
        <span>{item.label}</span>
      </span>
    </NavLink>
  );
}

function NavSection({
  label,
  icon,
  open,
  children,
}: {
  label: string;
  icon: IconName;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details className="admin-nav__section" open={open}>
      <summary>
        <span className="admin-nav__summary-label">
          <NavIcon name={icon} />
          <span>{label}</span>
        </span>
      </summary>
      <div className="admin-nav__section-body">{children}</div>
    </details>
  );
}

export function AdminShell({ children, capabilities, onLogout, failure }: ShellProps) {
  const [open, setOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const can = (code?: string) => !code || capabilities.includes(code);
  const analyticsCaps = ['catalog.product.read', 'pricing.read', 'inventory.read', 'seo.read'];
  const marketingCaps = [
    'catalog.product.read',
    'catalog.brand.read',
    'catalog.category.read',
    'seo.read',
  ];
  const canAnalytics = analyticsCaps.every((code) => capabilities.includes(code));
  const canMarketing = marketingCaps.every((code) => capabilities.includes(code));
  const canContent = capabilities.includes('content.read');
  const canMerchandisingRules = capabilities.includes('merchandising.rules.read');
  const canReview = capabilities.includes('content.review');
  const catalogOpen =
    location.pathname.startsWith('/catalog/') || location.pathname.startsWith('/products/');
  const reportsOpen = location.pathname === '/analytics' || location.pathname === '/marketing';
  const daroTimeOpen = location.pathname.startsWith('/marketing/promotions');
  const availableQuickRoutes = quickRoutes.filter((route) =>
    (route.capabilities ?? []).every((code) => capabilities.includes(code)),
  );
  const currentRouteLabel =
    [...availableQuickRoutes]
      .sort((a, b) => b.to.length - a.to.length)
      .find((route) =>
        route.to === '/' ? location.pathname === '/' : location.pathname.startsWith(route.to),
      )?.label ?? 'داشبورد';

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open || !window.matchMedia('(max-width: 980px)').matches) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const sidebar = sidebarRef.current;
    const navigable = () =>
      Array.from(
        sidebar?.querySelectorAll<HTMLElement>('a[href], summary, button:not(:disabled)') ?? [],
      ).filter((element) => element.getClientRects().length > 0);
    navigable()[0]?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      }
      if (event.key !== 'Tab') return;
      const items = navigable();
      if (!items.length) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      menuButtonRef.current?.focus();
    };
  }, [open]);

  async function toggleFullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }

  return (
    <div className={open ? 'admin-layout admin-layout--menu-open' : 'admin-layout'} dir="rtl">
      <a className="admin-skip-link" href="#admin-main">
        پرش به محتوای اصلی
      </a>
      <aside ref={sidebarRef} id="admin-sidebar" className="admin-sidebar" aria-label="راهبری پنل">
        {open && (
          <button
            type="button"
            className="admin-menu-close"
            onClick={() => setOpen(false)}
            aria-label="بستن منوی مدیریت"
          >
            بستن منو ×
          </button>
        )}
        <div className="admin-brand">
          <img
            className="admin-brand__approved-logo"
            src="/brand/approved-horizontal.webp"
            alt="دارومارکت"
            width={920}
            height={255}
          />
          <small className="admin-brand__subtitle">پنل مدیریت</small>
        </div>

        <nav className="admin-nav">
          <MenuLink item={{ to: '/', label: 'داشبورد', icon: 'dashboard' }} />

          <NavSection label="مدیریت کاتالوگ" icon="catalog" open={catalogOpen}>
            {catalog
              .filter((item) => can(item.capability))
              .map((item) => (
                <MenuLink key={item.to} item={item} />
              ))}
          </NavSection>

          {canContent && (
            <>
              <MenuLink
                item={{
                  to: '/merchandising/home-template',
                  label: 'مدیریت صفحه اصلی',
                  icon: 'home',
                }}
              />
              <MenuLink
                item={{
                  to: '/merchandising/collections',
                  label: 'پروداکت کالکشن‌ها',
                  icon: 'collection',
                }}
              />
              <MenuLink
                item={{
                  to: '/merchandising/banners',
                  label: 'مدیریت بنرها',
                  icon: 'banner',
                }}
              />
              <MenuLink
                item={{
                  to: '/merchandising/banner-lists',
                  label: 'بنر لیست‌ها',
                  icon: 'collection',
                }}
              />
              <MenuLink
                item={{
                  to: '/merchandising/landings',
                  label: 'مدیریت لندینگ‌ها',
                  icon: 'landing',
                }}
              />
              <MenuLink
                item={{
                  to: '/content/articles',
                  label: 'خواندنی‌ها',
                  icon: 'review',
                }}
              />
            </>
          )}

          {canMerchandisingRules && (
            <MenuLink
              item={{
                to: '/merchandising/rules',
                label: 'Merchandising Rules',
                icon: 'collection',
              }}
            />
          )}

          {canReview && (
            <MenuLink
              item={{
                to: '/content/reviews',
                label: 'نظرات و امتیازها',
                icon: 'review',
              }}
            />
          )}

          {(canAnalytics || canMarketing) && (
            <NavSection label="گزارش‌ها و مارکتینگ" icon="analytics" open={reportsOpen}>
              {canAnalytics && (
                <MenuLink
                  item={{ to: '/analytics', label: 'داشبورد آنالیتیکس', icon: 'analytics' }}
                />
              )}
              {canMarketing && (
                <MenuLink
                  item={{ to: '/marketing', label: 'داشبورد مارکتینگ', icon: 'dashboard' }}
                />
              )}
            </NavSection>
          )}

          {can('promotion.read') && (
            <NavSection label="داروتایم" icon="banner" open={daroTimeOpen}>
              <MenuLink
                item={{
                  to: '/marketing/promotions',
                  label: 'کمپین‌های داروتایم',
                  icon: 'banner',
                }}
              />
            </NavSection>
          )}
          {can('content.read') && (
            <MenuLink
              item={{
                to: '/marketing/sms',
                label:
                  '\u0645\u062f\u06cc\u0631\u06cc\u062a \u067e\u06cc\u0627\u0645\u06a9\u200c\u0647\u0627',
                icon: 'template',
              }}
            />
          )}

          <NavSection label="عملیات فروشگاه" icon="orders">
            {can('inventory.read') && (
              <MenuLink
                item={{ to: '/inventory/ledger', label: 'Inventory Ledger', icon: 'catalog' }}
              />
            )}
            {can('pricing.read') && (
              <MenuLink
                item={{ to: '/settings/checkout', label: 'حداقل مبلغ خرید', icon: 'settings' }}
              />
            )}
            {can('pricing.read') && (
              <MenuLink
                item={{
                  to: '/pricing',
                  label: 'Price History & Scheduled Pricing',
                  icon: 'analytics',
                }}
              />
            )}
            {can('order.read') && (
              <>
                <MenuLink item={{ to: '/shipments', label: 'ارسال‌ها', icon: 'orders' }} />
                <MenuLink item={{ to: '/shipping', label: 'روش‌های ارسال', icon: 'orders' }} />
                <MenuLink item={{ to: '/orders', label: 'سفارش‌ها', icon: 'orders' }} />
              </>
            )}
            {can('customer.read') && (
              <MenuLink item={{ to: '/customers', label: 'مشتریان', icon: 'orders' }} />
            )}
            {can('payment.read') && (
              <MenuLink item={{ to: '/payments', label: 'پرداخت‌ها', icon: 'orders' }} />
            )}
          </NavSection>

          <NavSection label="سیستم و دسترسی" icon="settings">
            {can('catalog.product.read') && (
              <>
                <MenuLink
                  item={{
                    to: '/operations/import-export',
                    label: 'Import / Export Center',
                    icon: 'catalog',
                  }}
                />
                <MenuLink
                  item={{
                    to: '/operations/data-quality',
                    label: 'Catalog Data Quality',
                    icon: 'catalog',
                  }}
                />
              </>
            )}
            {can('seo.read') && (
              <MenuLink item={{ to: '/seo', label: 'SEO Control Center', icon: 'analytics' }} />
            )}
            {can('system.config.read') && (
              <MenuLink
                item={{
                  to: '/settings/configuration',
                  label: 'مرکز تنظیمات و سرویس‌ها',
                  icon: 'settings',
                }}
              />
            )}
            {can('staff.read') && (
              <MenuLink item={{ to: '/access', label: 'کاربران و نقش‌ها', icon: 'settings' }} />
            )}
            {can('feature_flag.read') && (
              <MenuLink
                item={{
                  to: '/marketing/feature-flags',
                  label: 'Feature Flags & Experiments',
                  icon: 'settings',
                }}
              />
            )}
            {can('audit.read') && (
              <>
                <MenuLink
                  item={{ to: '/operations/errors', label: 'مرکز پایش خطاها', icon: 'analytics' }}
                />
                <MenuLink
                  item={{ to: '/operations/audit', label: 'Admin Audit Log', icon: 'analytics' }}
                />
              </>
            )}
            <MenuLink
              item={{ to: '/notifications', label: 'Admin Notification Center', icon: 'settings' }}
            />
            {can('operations.jobs.read') && (
              <MenuLink item={{ to: '/operations/jobs', label: 'Jobها', icon: 'settings' }} />
            )}
          </NavSection>
        </nav>
      </aside>

      <div className="admin-workspace">
        <header className="admin-topbar">
          <div className="admin-topbar__primary">
            <button
              ref={menuButtonRef}
              className="admin-menu-button"
              type="button"
              onClick={() => setOpen((value) => !value)}
              aria-label="باز و بسته کردن منو"
              aria-expanded={open}
              aria-controls="admin-sidebar"
            >
              <span aria-hidden="true">☰</span>
            </button>
            <div className="admin-topbar__context">
              <small>دارومارکت / پنل مدیریت</small>
              <b>{currentRouteLabel}</b>
            </div>
          </div>

          <GlobalAdminSearch capabilities={capabilities} routes={quickRoutes} />

          <div className="admin-topbar__actions">
            <NotificationBell />
            <button
              type="button"
              className="admin-topbar__icon-button"
              onClick={() => void toggleFullscreen()}
              aria-label="تمام صفحه"
              title="تمام صفحه"
            >
              <span aria-hidden="true">⛶</span>
            </button>
            <span className="admin-topbar__separator" aria-hidden="true" />
            <button type="button" className="admin-topbar__logout" onClick={onLogout}>
              خروج
            </button>
          </div>
        </header>

        {failure && (
          <div className="admin-global-alert" role="alert">
            {failure}
          </div>
        )}
        <main id="admin-main" className="admin-content" tabIndex={-1}>
          {children}
        </main>
      </div>

      {open && (
        <button
          type="button"
          className="admin-backdrop"
          aria-label="بستن منو"
          onClick={() => setOpen(false)}
        />
      )}
    </div>
  );
}
