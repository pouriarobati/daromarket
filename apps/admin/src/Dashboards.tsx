import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from './api.js';
import { adminErrorText } from './errors/admin-errors.js';
import { RumDashboard } from './RumDashboard.js';
import { CheckoutFunnelDashboard } from './CheckoutFunnelDashboard.js';

type S = components['schemas'];
const formatNumber = new Intl.NumberFormat('fa-IR');

function toman(irr: string): string {
  return formatNumber.format(BigInt(irr) / 10n) + ' تومان';
}

function Metric({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string;
  value: number | string;
  hint?: string;
  tone?: 'neutral' | 'good' | 'warning';
}) {
  return (
    <article className={'metric-card metric-card--' + tone}>
      <p>{label}</p>
      <strong>{typeof value === 'number' ? formatNumber.format(value) : value}</strong>
      {hint && <small>{hint}</small>}
    </article>
  );
}

function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="page-header__action">{action}</div>}
    </div>
  );
}
function WorkQueue({
  items,
}: {
  items: Array<{ label: string; value: number; href: string; tone?: 'warning' | 'neutral' }>;
}) {
  return (
    <div className="work-queue">
      {items.map((item) => (
        <Link key={item.label} to={item.href} className="work-queue__item">
          <span>
            <b>{item.label}</b>
            <small>برای بررسی وارد بخش مربوط شوید</small>
          </span>
          <strong className={item.tone === 'warning' && item.value > 0 ? 'is-warning' : ''}>
            {formatNumber.format(item.value)}
          </strong>
        </Link>
      ))}
    </div>
  );
}

export function OverviewDashboard({ capabilities }: { capabilities: string[] }) {
  const analyticsCaps = ['catalog.product.read', 'pricing.read', 'inventory.read', 'seo.read'];
  const canAnalytics = analyticsCaps.every((code) => capabilities.includes(code));
  const canMarketing = [
    'catalog.product.read',
    'catalog.brand.read',
    'catalog.category.read',
    'seo.read',
  ].every((code) => capabilities.includes(code));
  const [data, setData] = useState<S['AnalyticsDashboard']>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!canAnalytics) return;
    void api
      .call('admin.reporting.analytics')
      .then(setData, (failure) => setError('دریافت خلاصه عملکرد: ' + adminErrorText(failure)));
  }, [canAnalytics]);

  return (
    <>
      <PageHeader
        title="داشبورد مدیریت"
        description="نمای سریع عملیات روزانه دارومارکت؛ KPIهای واقعی فروش و کاتالوگ در کنار ورودی مستقیم به ابزارهای اصلی."
        action={
          capabilities.includes('catalog.product.read') ? (
            <Link className="button button--primary" to="/catalog/products">
              مدیریت محصولات
            </Link>
          ) : undefined
        }
      />

      {canAnalytics && !data && (
        <div className="dashboard-loading" role={error ? 'alert' : 'status'}>
          {error || 'در حال دریافت خلاصه عملکرد…'}
        </div>
      )}

      {data && (
        <>
          <div className="metric-grid metric-grid--overview">
            <Metric label="سفارش ۷ روز" value={data.orders7d} hint="بر اساس سفارش‌های ثبت‌شده" />
            <Metric
              label="فروش ۷ روز"
              value={toman(data.revenue7dIrr)}
              hint="درآمد قطعی ثبت‌شده"
              tone="good"
            />
            <Metric
              label="Conversion هفت‌روزه"
              value={formatNumber.format(data.conversionRate7d) + '٪'}
              hint="Session تا Purchase"
            />
            <Metric
              label="محصول فعال"
              value={data.activeProducts}
              hint={formatNumber.format(data.inactiveProducts) + ' محصول غیرفعال'}
            />
          </div>

          <div className="dashboard-columns dashboard-columns--overview">
            <section className="panel-card">
              <div className="panel-card__heading">
                <div>
                  <h2>سلامت فروشگاه</h2>
                  <p>وضعیت فعلی Catalog، Pricing و Inventory.</p>
                </div>
                <Link to="/analytics">جزئیات آنالیتیکس</Link>
              </div>
              <dl className="compact-stats">
                <div>
                  <dt>SKU فعال</dt>
                  <dd>{formatNumber.format(data.skusEnabled)}</dd>
                </div>
                <div>
                  <dt>SKU دارای قیمت جاری</dt>
                  <dd>{formatNumber.format(data.skusWithCurrentPrice)}</dd>
                </div>
                <div>
                  <dt>SKU دارای موجودی</dt>
                  <dd>{formatNumber.format(data.skusInStock)}</dd>
                </div>
                <div>
                  <dt>موجودی قابل ارائه</dt>
                  <dd>{formatNumber.format(data.availableUnits)}</dd>
                </div>
              </dl>
            </section>

            <section className="panel-card">
              <div className="panel-card__heading">
                <div>
                  <h2>عملکرد امروز</h2>
                  <p>Snapshot کوتاه برای تصمیم‌های روزانه.</p>
                </div>
              </div>
              <dl className="compact-stats">
                <div>
                  <dt>فروش امروز</dt>
                  <dd>{toman(data.revenueTodayIrr)}</dd>
                </div>
                <div>
                  <dt>AOV سی‌روزه</dt>
                  <dd>{toman(data.aov30dIrr)}</dd>
                </div>
                <div>
                  <dt>Session هفت‌روزه</dt>
                  <dd>{formatNumber.format(data.sessions7d)}</dd>
                </div>
                <div>
                  <dt>Purchase هفت‌روزه</dt>
                  <dd>{formatNumber.format(data.purchases7d)}</dd>
                </div>
              </dl>
            </section>
          </div>
        </>
      )}

      <div className="dashboard-launch-grid">
        {canAnalytics && (
          <Link className="launch-card" to="/analytics">
            <span className="launch-card__eyebrow">Commerce & Product</span>
            <b>داشبورد آنالیتیکس</b>
            <span>فروش، Conversion، Catalog، Pricing و Inventory</span>
          </Link>
        )}
        {canMarketing && (
          <Link className="launch-card" to="/marketing">
            <span className="launch-card__eyebrow">Growth & Discovery</span>
            <b>داشبورد مارکتینگ</b>
            <span>Search، SEO، CTR، Campaign و Merchandising</span>
          </Link>
        )}
        {capabilities.includes('catalog.product.read') && (
          <Link className="launch-card" to="/catalog/products">
            <span className="launch-card__eyebrow">Catalog</span>
            <b>مدیریت محصولات</b>
            <span>محصول، SKU، قیمت، موجودی و وضعیت فعال/غیرفعال</span>
          </Link>
        )}
      </div>
    </>
  );
}

export function AnalyticsDashboard() {
  const [data, setData] = useState<S['AnalyticsDashboard']>();
  const [error, setError] = useState('');
  useEffect(() => {
    void api
      .call('admin.reporting.analytics')
      .then(setData, (failure) =>
        setError('دریافت داده‌های آنالیتیکس: ' + adminErrorText(failure)),
      );
  }, []);
  if (!data)
    return <p role={error ? 'alert' : 'status'}>{error || 'در حال دریافت داده‌های آنالیتیکس…'}</p>;

  const priceCoverage = data.skusEnabled
    ? Math.round((data.skusWithCurrentPrice / data.skusEnabled) * 100)
    : 0;
  const stockCoverage = data.skusEnabled
    ? Math.round((data.skusInStock / data.skusEnabled) * 100)
    : 0;

  return (
    <>
      <PageHeader
        title="داشبورد آنالیتیکس"
        description="KPIهای واقعی Commerce و Product از Order، Storefront Events، Catalog، Pricing و Inventory."
      />
      <div className="metric-grid">
        <Metric label="سفارش ۷ روز" value={data.orders7d} />
        <Metric label="فروش ۷ روز" value={toman(data.revenue7dIrr)} tone="good" />
        <Metric
          label="Conversion هفت‌روزه"
          value={formatNumber.format(data.conversionRate7d) + '٪'}
        />
        <Metric label="AOV سی‌روزه" value={toman(data.aov30dIrr)} />
      </div>
      <CheckoutFunnelDashboard />
      <RumDashboard />
      <div className="dashboard-columns">
        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>فانل ۷ روز اخیر</h2>
              <p>از session تا خرید، بر اساس eventهای واقعی Storefront.</p>
            </div>
          </div>
          <dl className="compact-stats">
            <div>
              <dt>Session</dt>
              <dd>{formatNumber.format(data.sessions7d)}</dd>
            </div>
            <div>
              <dt>Product View</dt>
              <dd>{formatNumber.format(data.productViews7d)}</dd>
            </div>
            <div>
              <dt>Add to Cart</dt>
              <dd>{formatNumber.format(data.addToCarts7d)}</dd>
            </div>
            <div>
              <dt>Checkout Start</dt>
              <dd>{formatNumber.format(data.checkoutStarts7d)}</dd>
            </div>
            <div>
              <dt>Purchase</dt>
              <dd>{formatNumber.format(data.purchases7d)}</dd>
            </div>
          </dl>
        </section>

        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>سلامت Catalog</h2>
              <p>فعال بودن محصول مستقل از آمادگی داده‌های تجاری است.</p>
            </div>
          </div>
          <dl className="compact-stats">
            <div>
              <dt>کل محصولات</dt>
              <dd>{formatNumber.format(data.productsTotal)}</dd>
            </div>
            <div>
              <dt>محصول فعال</dt>
              <dd>{formatNumber.format(data.activeProducts)}</dd>
            </div>
            <div>
              <dt>محصول غیرفعال</dt>
              <dd>{formatNumber.format(data.inactiveProducts)}</dd>
            </div>
            <div>
              <dt>SKU فعال</dt>
              <dd>{formatNumber.format(data.skusEnabled)}</dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>پوشش Pricing و Inventory</h2>
            <p>کمبود قیمت یا موجودی محصول را مخفی نمی‌کند؛ فقط قابلیت خرید را محدود می‌کند.</p>
          </div>
        </div>
        <div className="progress-row">
          <span>SKU دارای قیمت جاری</span>
          <b>{formatNumber.format(priceCoverage)}٪</b>
        </div>
        <progress max="100" value={priceCoverage}>
          {priceCoverage}%
        </progress>
        <div className="progress-row">
          <span>SKU دارای موجودی قابل ارائه</span>
          <b>{formatNumber.format(stockCoverage)}٪</b>
        </div>
        <progress max="100" value={stockCoverage}>
          {stockCoverage}%
        </progress>
        <dl className="compact-stats">
          <div>
            <dt>حساب‌های موجودی</dt>
            <dd>{formatNumber.format(data.inventoryAccounts)}</dd>
          </div>
          <div>
            <dt>واحد موجود قابل ارائه</dt>
            <dd>{formatNumber.format(data.availableUnits)}</dd>
          </div>
          <div>
            <dt>فروش امروز</dt>
            <dd>{toman(data.revenueTodayIrr)}</dd>
          </div>
          <div>
            <dt>فروش ۳۰ روز</dt>
            <dd>{toman(data.revenue30dIrr)}</dd>
          </div>
        </dl>
      </section>

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>محصولات برتر ۳۰ روز</h2>
            <p>ترکیب رفتار کاربر و فروش قطعی.</p>
          </div>
        </div>
        {data.topProducts.length ? (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>محصول</th>
                  <th>View</th>
                  <th>Add to Cart</th>
                  <th>فروش واحدی</th>
                  <th>درآمد</th>
                </tr>
              </thead>
              <tbody>
                {data.topProducts.map((item) => (
                  <tr key={item.productId}>
                    <td>
                      <Link to={'/products/' + item.productId}>{item.title}</Link>
                    </td>
                    <td>{formatNumber.format(item.views)}</td>
                    <td>{formatNumber.format(item.addToCarts)}</td>
                    <td>{formatNumber.format(item.unitsSold)}</td>
                    <td>{toman(item.revenueIrr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">هنوز داده کافی ثبت نشده است.</p>
        )}
      </section>
      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>صف اقدام</h2>
            <p>Gapهای قابل اقدام در داده فعلی.</p>
          </div>
        </div>
        <WorkQueue
          items={[
            {
              label: 'محصول غیرفعال',
              value: data.inactiveProducts,
              href: '/catalog/products',
            },
            {
              label: 'SKU فعال بدون قیمت جاری',
              value: Math.max(0, data.skusEnabled - data.skusWithCurrentPrice),
              href: '/catalog/products',
              tone: 'warning',
            },
            {
              label: 'SKU فعال بدون موجودی',
              value: data.skusOutOfStock,
              href: '/catalog/products',
              tone: 'warning',
            },
          ]}
        />
      </section>
    </>
  );
}

export function MarketingDashboard() {
  const [data, setData] = useState<S['MarketingDashboard']>();
  const [error, setError] = useState('');
  useEffect(() => {
    void api
      .call('admin.reporting.marketing')
      .then(setData, (failure) => setError('دریافت داده‌های مارکتینگ: ' + adminErrorText(failure)));
  }, []);
  if (!data)
    return <p role={error ? 'alert' : 'status'}>{error || 'در حال دریافت داده‌های مارکتینگ…'}</p>;

  const discoveryCoverage = data.activeProducts
    ? Math.round((data.discoverableProducts / data.activeProducts) * 100)
    : 0;
  const indexCoverage = data.activeProductRoutes
    ? Math.round((data.indexableProductRoutes / data.activeProductRoutes) * 100)
    : 0;

  return (
    <>
      <PageHeader
        title="داشبورد مارکتینگ"
        description="Search، SEO، Merchandising و CTR بر اساس eventهای واقعی Storefront."
      />
      <div className="metric-grid">
        <Metric label="Page View هفت‌روزه" value={data.pageViews7d} />
        <Metric label="Product CTR" value={formatNumber.format(data.productCtr7d) + '٪'} />
        <Metric
          label="No-result Search"
          value={formatNumber.format(data.searchNoResultRate7d) + '٪'}
          tone={data.searchNoResultRate7d > 10 ? 'warning' : 'good'}
        />
        <Metric label="Promotion CTR" value={formatNumber.format(data.promotionCtr7d) + '٪'} />
      </div>

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>فانل جذب و فروش به تفکیک منبع (۷ روز اخیر)</h2>
            <p>
              نشست‌های ورودی ثبت‌شده در سایت، سبد، Checkout، ثبت‌نام واقعی و سفارش‌های پرداخت‌شده.
              فروش از دیتابیس سفارش محاسبه می‌شود؛ کلیک‌های داخل پلتفرم تبلیغاتی در این آمار نیست.
            </p>
          </div>
        </div>
        {data.acquisitionSources7d.length ? (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>منبع / کمپین</th>
                  <th>نشست</th>
                  <th>سبد</th>
                  <th>Checkout</th>
                  <th>ثبت‌نام</th>
                  <th>سفارش</th>
                  <th>پرداخت موفق</th>
                  <th>نرخ تبدیل نشست</th>
                  <th>فروش</th>
                </tr>
              </thead>
              <tbody>
                {data.acquisitionSources7d.map((item) => (
                  <tr key={[item.source, item.medium, item.campaign || ''].join(':')}>
                    <td>
                      <strong>
                        {item.source === 'direct'
                          ? 'مستقیم'
                          : item.source === 'unknown'
                            ? 'نامشخص (داده قدیمی)'
                            : item.source}
                      </strong>
                      <small>
                        {item.medium}
                        {item.campaign ? ' / ' + item.campaign : ''}
                      </small>
                    </td>
                    <td>{formatNumber.format(item.sessions)}</td>
                    <td>{formatNumber.format(item.addToCartSessions)}</td>
                    <td>{formatNumber.format(item.checkoutSessions)}</td>
                    <td>{formatNumber.format(item.registrations)}</td>
                    <td>{formatNumber.format(item.orders)}</td>
                    <td>{formatNumber.format(item.paidOrders)}</td>
                    <td>{formatNumber.format(item.conversionRate)}٪</td>
                    <td>{toman(item.revenueIrr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">هنوز نشست ورودی قابل گزارش در این بازه ثبت نشده است.</p>
        )}
      </section>

      <div className="dashboard-columns">
        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>Discovery Coverage</h2>
              <p>کیفیت route، SEO و تصویر برای محصولات فعال.</p>
            </div>
          </div>
          <div className="progress-row">
            <span>محصول Discovery-ready</span>
            <b>{formatNumber.format(discoveryCoverage)}٪</b>
          </div>
          <progress max="100" value={discoveryCoverage}>
            {discoveryCoverage}%
          </progress>
          <div className="progress-row">
            <span>Routeهای indexable</span>
            <b>{formatNumber.format(indexCoverage)}٪</b>
          </div>
          <progress max="100" value={indexCoverage}>
            {indexCoverage}%
          </progress>
          <dl className="compact-stats">
            <div>
              <dt>محصول فعال</dt>
              <dd>{formatNumber.format(data.activeProducts)}</dd>
            </div>
            <div>
              <dt>دارای تصویر اصلی</dt>
              <dd>{formatNumber.format(data.productsWithPrimaryMedia)}</dd>
            </div>
            <div>
              <dt>برند فعال</dt>
              <dd>{formatNumber.format(data.activeBrands)}</dd>
            </div>
            <div>
              <dt>کتگوری فعال</dt>
              <dd>{formatNumber.format(data.activeCategories)}</dd>
            </div>
          </dl>
        </section>
        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>Engagement ۷ روز اخیر</h2>
              <p>Impression و Click واقعی روی Storefront.</p>
            </div>
          </div>
          <dl className="compact-stats">
            <div>
              <dt>Product Impression</dt>
              <dd>{formatNumber.format(data.productImpressions7d)}</dd>
            </div>
            <div>
              <dt>Product Click</dt>
              <dd>{formatNumber.format(data.productClicks7d)}</dd>
            </div>
            <div>
              <dt>Promotion Impression</dt>
              <dd>{formatNumber.format(data.promotionImpressions7d)}</dd>
            </div>
            <div>
              <dt>Promotion Click</dt>
              <dd>{formatNumber.format(data.promotionClicks7d)}</dd>
            </div>
            <div>
              <dt>Collection Impression</dt>
              <dd>{formatNumber.format(data.collectionImpressions7d)}</dd>
            </div>
            <div>
              <dt>Collection Click</dt>
              <dd>{formatNumber.format(data.collectionClicks7d)}</dd>
            </div>
          </dl>
        </section>
      </div>

      <div className="dashboard-columns">
        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>جستجوهای پرتکرار</h2>
              <p>عبارت‌های واقعی ۷ روز اخیر.</p>
            </div>
          </div>
          {data.topSearches.length ? (
            <ol className="rank-list">
              {data.topSearches.map((item) => (
                <li key={item.query}>
                  <span>{item.query}</span>
                  <b>{formatNumber.format(item.count)}</b>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">هنوز جستجویی ثبت نشده است.</p>
          )}
        </section>

        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>Zero-result Search</h2>
              <p>مهم‌ترین فرصت‌های بهبود Catalog و Search.</p>
            </div>
          </div>
          {data.zeroResultSearches.length ? (
            <ol className="rank-list">
              {data.zeroResultSearches.map((item) => (
                <li key={item.query}>
                  <span>{item.query}</span>
                  <b>{formatNumber.format(item.count)}</b>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">در ۷ روز اخیر جستجوی بدون نتیجه ثبت نشده است.</p>
          )}
        </section>
      </div>
      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>SEO Health</h2>
            <p>موارد قابل اقدام روی routeهای فعال محصول.</p>
          </div>
        </div>
        <WorkQueue
          items={[
            {
              label: 'Route بدون Title',
              value: data.seoMissingTitle,
              href: '/catalog/products',
              tone: 'warning',
            },
            {
              label: 'Route بدون Description',
              value: data.seoMissingDescription,
              href: '/catalog/products',
              tone: 'warning',
            },
            {
              label: 'محصول فعال ولی Discovery-ready نیست',
              value: Math.max(0, data.activeProducts - data.discoverableProducts),
              href: '/catalog/products',
              tone: 'warning',
            },
          ]}
        />
      </section>

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>ابزارهای Growth و Merchandising</h2>
            <p>ورودی مستقیم به ابزارهایی که داده‌ی این داشبورد را می‌سازند.</p>
          </div>
        </div>
        <div className="capability-grid">
          <Link
            className="capability-card capability-card--ready"
            to="/merchandising/home-template"
          >
            <span>Homepage</span>
            <b>مدیریت صفحه اصلی</b>
            <small>Preview، ترتیب و Publish template</small>
            <em>فعال</em>
          </Link>
          <Link className="capability-card capability-card--ready" to="/merchandising/collections">
            <span>Discovery</span>
            <b>پروداکت کالکشن‌ها</b>
            <small>Category / Brand / Search / Manual</small>
            <em>فعال</em>
          </Link>
          <Link className="capability-card capability-card--ready" to="/merchandising/banners">
            <span>Campaign</span>
            <b>مدیریت بنرها</b>
            <small>Impression و Click قابل اندازه‌گیری</small>
            <em>فعال</em>
          </Link>
          <Link className="capability-card capability-card--ready" to="/merchandising/landings">
            <span>Content</span>
            <b>مدیریت لندینگ‌ها</b>
            <small>Landing Section و مسیرهای Discovery</small>
            <em>فعال</em>
          </Link>
        </div>
      </section>
    </>
  );
}
