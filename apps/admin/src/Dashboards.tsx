import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from './api.js';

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

export function OverviewDashboard() {
  return (
    <>
      <PageHeader
        title="داشبورد"
        description="مرکز عملیات دارومارکت؛ کاتالوگ، فروش، رفتار کاربران، Discovery و SEO از اینجا پایش می‌شود."
        action={
          <Link className="button button--primary" to="/catalog/products">
            مدیریت محصولات
          </Link>
        }
      />
      <div className="dashboard-launch-grid">
        <Link className="launch-card" to="/analytics">
          <span className="launch-card__eyebrow">Commerce & Product</span>
          <b>داشبورد آنالیتیکس</b>
          <span>فروش، Conversion، Catalog، Pricing و Inventory</span>
        </Link>
        <Link className="launch-card" to="/marketing">
          <span className="launch-card__eyebrow">Growth & Discovery</span>
          <b>داشبورد مارکتینگ</b>
          <span>Search، SEO، CTR، Campaign و Merchandising</span>
        </Link>
        <Link className="launch-card" to="/catalog/products">
          <span className="launch-card__eyebrow">Catalog</span>
          <b>مدیریت محصولات</b>
          <span>محصول، SKU، قیمت، موجودی و وضعیت فعال/غیرفعال</span>
        </Link>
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
      .then(setData, () => setError('دریافت داده‌های آنالیتیکس انجام نشد.'));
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
        <Metric label="Conversion هفت‌روزه" value={formatNumber.format(data.conversionRate7d) + '٪'} />
        <Metric label="AOV سی‌روزه" value={toman(data.aov30dIrr)} />
      </div>
      <div className="dashboard-columns">
        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>فانل ۷ روز اخیر</h2>
              <p>از session تا خرید، بر اساس eventهای واقعی Storefront.</p>
            </div>
          </div>
          <dl className="compact-stats">
            <div><dt>Session</dt><dd>{formatNumber.format(data.sessions7d)}</dd></div>
            <div><dt>Product View</dt><dd>{formatNumber.format(data.productViews7d)}</dd></div>
            <div><dt>Add to Cart</dt><dd>{formatNumber.format(data.addToCarts7d)}</dd></div>
            <div><dt>Checkout Start</dt><dd>{formatNumber.format(data.checkoutStarts7d)}</dd></div>
            <div><dt>Purchase</dt><dd>{formatNumber.format(data.purchases7d)}</dd></div>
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
            <div><dt>کل محصولات</dt><dd>{formatNumber.format(data.productsTotal)}</dd></div>
            <div><dt>محصول فعال</dt><dd>{formatNumber.format(data.activeProducts)}</dd></div>
            <div><dt>محصول غیرفعال</dt><dd>{formatNumber.format(data.inactiveProducts)}</dd></div>
            <div><dt>SKU فعال</dt><dd>{formatNumber.format(data.skusEnabled)}</dd></div>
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
        <progress max="100" value={priceCoverage}>{priceCoverage}%</progress>
        <div className="progress-row">
          <span>SKU دارای موجودی قابل ارائه</span>
          <b>{formatNumber.format(stockCoverage)}٪</b>
        </div>
        <progress max="100" value={stockCoverage}>{stockCoverage}%</progress>
        <dl className="compact-stats">
          <div><dt>حساب‌های موجودی</dt><dd>{formatNumber.format(data.inventoryAccounts)}</dd></div>
          <div><dt>واحد موجود قابل ارائه</dt><dd>{formatNumber.format(data.availableUnits)}</dd></div>
          <div><dt>فروش امروز</dt><dd>{toman(data.revenueTodayIrr)}</dd></div>
          <div><dt>فروش ۳۰ روز</dt><dd>{toman(data.revenue30dIrr)}</dd></div>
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
                  <th>محصول</th><th>View</th><th>Add to Cart</th><th>فروش واحدی</th><th>درآمد</th>
                </tr>
              </thead>
              <tbody>
                {data.topProducts.map((item) => (
                  <tr key={item.productId}>
                    <td><Link to={'/products/' + item.productId}>{item.title}</Link></td>
                    <td>{formatNumber.format(item.views)}</td>
                    <td>{formatNumber.format(item.addToCarts)}</td>
                    <td>{formatNumber.format(item.unitsSold)}</td>
                    <td>{toman(item.revenueIrr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="muted">هنوز داده کافی ثبت نشده است.</p>}
      </section>
      <section className="panel-card">
        <div className="panel-card__heading">
          <div><h2>صف اقدام</h2><p>Gapهای قابل اقدام در داده فعلی.</p></div>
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
      .then(setData, () => setError('دریافت داده‌های مارکتینگ انجام نشد.'));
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

      <div className="dashboard-columns">
        <section className="panel-card">
          <div className="panel-card__heading">
            <div><h2>Discovery Coverage</h2><p>کیفیت route، SEO و تصویر برای محصولات فعال.</p></div>
          </div>
          <div className="progress-row">
            <span>محصول Discovery-ready</span>
            <b>{formatNumber.format(discoveryCoverage)}٪</b>
          </div>
          <progress max="100" value={discoveryCoverage}>{discoveryCoverage}%</progress>
          <div className="progress-row">
            <span>Routeهای indexable</span>
            <b>{formatNumber.format(indexCoverage)}٪</b>
          </div>
          <progress max="100" value={indexCoverage}>{indexCoverage}%</progress>
          <dl className="compact-stats">
            <div><dt>محصول فعال</dt><dd>{formatNumber.format(data.activeProducts)}</dd></div>
            <div><dt>دارای تصویر اصلی</dt><dd>{formatNumber.format(data.productsWithPrimaryMedia)}</dd></div>
            <div><dt>برند فعال</dt><dd>{formatNumber.format(data.activeBrands)}</dd></div>
            <div><dt>کتگوری فعال</dt><dd>{formatNumber.format(data.activeCategories)}</dd></div>
          </dl>
        </section>
        <section className="panel-card">
          <div className="panel-card__heading">
            <div><h2>Engagement ۷ روز اخیر</h2><p>Impression و Click واقعی روی Storefront.</p></div>
          </div>
          <dl className="compact-stats">
            <div><dt>Product Impression</dt><dd>{formatNumber.format(data.productImpressions7d)}</dd></div>
            <div><dt>Product Click</dt><dd>{formatNumber.format(data.productClicks7d)}</dd></div>
            <div><dt>Promotion Impression</dt><dd>{formatNumber.format(data.promotionImpressions7d)}</dd></div>
            <div><dt>Promotion Click</dt><dd>{formatNumber.format(data.promotionClicks7d)}</dd></div>
            <div><dt>Collection Impression</dt><dd>{formatNumber.format(data.collectionImpressions7d)}</dd></div>
            <div><dt>Collection Click</dt><dd>{formatNumber.format(data.collectionClicks7d)}</dd></div>
          </dl>
        </section>
      </div>

      <div className="dashboard-columns">
        <section className="panel-card">
          <div className="panel-card__heading">
            <div><h2>جستجوهای پرتکرار</h2><p>عبارت‌های واقعی ۷ روز اخیر.</p></div>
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
          ) : <p className="muted">هنوز جستجویی ثبت نشده است.</p>}
        </section>

        <section className="panel-card">
          <div className="panel-card__heading">
            <div><h2>Zero-result Search</h2><p>مهم‌ترین فرصت‌های بهبود Catalog و Search.</p></div>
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
          ) : <p className="muted">در ۷ روز اخیر جستجوی بدون نتیجه ثبت نشده است.</p>}
        </section>
      </div>
      <section className="panel-card">
        <div className="panel-card__heading">
          <div><h2>SEO Health</h2><p>موارد قابل اقدام روی routeهای فعال محصول.</p></div>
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
          <Link className="capability-card capability-card--ready" to="/merchandising/home-template">
            <span>Homepage</span><b>مدیریت صفحه اصلی</b><small>Preview، ترتیب و Publish template</small><em>فعال</em>
          </Link>
          <Link className="capability-card capability-card--ready" to="/merchandising/collections">
            <span>Discovery</span><b>پروداکت کالکشن‌ها</b><small>Category / Brand / Search / Manual</small><em>فعال</em>
          </Link>
          <Link className="capability-card capability-card--ready" to="/merchandising/banners">
            <span>Campaign</span><b>مدیریت بنرها</b><small>Impression و Click قابل اندازه‌گیری</small><em>فعال</em>
          </Link>
          <Link className="capability-card capability-card--ready" to="/merchandising/landings">
            <span>Content</span><b>مدیریت لندینگ‌ها</b><small>Landing Row و مسیرهای Discovery</small><em>فعال</em>
          </Link>
        </div>
      </section>
    </>
  );
}
