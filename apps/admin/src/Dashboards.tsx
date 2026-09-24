import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from './api.js';

type S = components['schemas'];
const formatNumber = new Intl.NumberFormat('fa-IR');

function Metric({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string;
  value: number;
  hint?: string;
  tone?: 'neutral' | 'good' | 'warning';
}) {
  return (
    <article className={'metric-card metric-card--' + tone}>
      <p>{label}</p>
      <strong>{formatNumber.format(value)}</strong>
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
        description="مرکز عملیات دارومارکت؛ داده، کاتالوگ، Discovery و آمادگی انتشار از اینجا پیگیری می‌شود."
        action={
          <Link className="button button--primary" to="/catalog/products">
            مدیریت محصولات
          </Link>
        }
      />
      <div className="dashboard-launch-grid">
        <Link className="launch-card" to="/analytics">
          <span className="launch-card__eyebrow">Operations</span>
          <b>داشبورد آنالیتیکس</b>
          <span>Catalog، Pricing، Inventory و کیفیت داده</span>
        </Link>
        <Link className="launch-card" to="/marketing">
          <span className="launch-card__eyebrow">Growth & Discovery</span>
          <b>داشبورد مارکتینگ</b>
          <span>SEO، Discovery، برندها و آمادگی merchandising</span>
        </Link>
        <Link className="launch-card" to="/catalog/products">
          <span className="launch-card__eyebrow">Catalog</span>
          <b>مدیریت محصولات</b>
          <span>محصولات، انتشار، SKU، قیمت و موجودی</span>
        </Link>
      </div>
      <section className="panel-card panel-card--notice">
        <h2>Commerce metrics هنوز فعال نیست</h2>
        <p className="muted">
          Revenue، Conversion، AOV، Orders و ROAS فقط پس از فعال شدن Order / Payment / Promotion و
          event tracking معتبر نمایش داده می‌شوند. هیچ عدد تخمینی یا ساختگی نشان داده نمی‌شود.
        </p>
      </section>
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
        description="نمای عملیاتی داده‌های واقعی Catalog، Pricing و Inventory؛ مناسب برای تشخیص gapهای اجرایی."
      />
      <div className="metric-grid">
        <Metric label="کل محصولات" value={data.productsTotal} />
        <Metric
          label="محصول منتشرشده"
          value={data.productsPublished}
          tone={data.productsPublished ? 'good' : 'neutral'}
        />
        <Metric label="SKU فعال" value={data.skusEnabled} />
        <Metric
          label="SKU بدون موجودی"
          value={data.skusOutOfStock}
          tone={data.skusOutOfStock ? 'warning' : 'good'}
        />
      </div>

      <div className="dashboard-columns">
        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>پوشش داده تجاری</h2>
              <p>آیا SKUهای فعال برای نمایش تجاری داده کافی دارند؟</p>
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
          </dl>
        </section>

        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>چرخه عمر محصول</h2>
              <p>توزیع وضعیت محصولات غیرآرشیوی.</p>
            </div>
          </div>
          <dl className="compact-stats">
            <div>
              <dt>Draft</dt>
              <dd>{formatNumber.format(data.productsDraft)}</dd>
            </div>
            <div>
              <dt>Published</dt>
              <dd>{formatNumber.format(data.productsPublished)}</dd>
            </div>
            <div>
              <dt>Unpublished</dt>
              <dd>{formatNumber.format(data.productsUnpublished)}</dd>
            </div>
          </dl>
          <Link className="button button--primary" to="/catalog/products">
            مدیریت محصولات
          </Link>
        </section>
      </div>

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>صف اقدام</h2>
            <p>مواردی که مستقیماً از داده فعلی قابل شناسایی هستند.</p>
          </div>
        </div>
        <WorkQueue
          items={[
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
            {
              label: 'محصول Draft',
              value: data.productsDraft,
              href: '/catalog/products',
            },
          ]}
        />
      </section>

      <section className="panel-card panel-card--notice">
        <h2>آنالیتیکس فروش</h2>
        <p>
          Revenue، Orders، Conversion Rate، AOV و Retention بعد از فعال شدن Order/Checkout/Payment
          به این داشبورد اضافه می‌شوند.
        </p>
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

  const discoveryCoverage = data.publishedProducts
    ? Math.round((data.discoverableProducts / data.publishedProducts) * 100)
    : 0;
  const indexCoverage = data.activeProductRoutes
    ? Math.round((data.indexableProductRoutes / data.activeProductRoutes) * 100)
    : 0;

  return (
    <>
      <PageHeader
        title="داشبورد مارکتینگ"
        description="مرکز readiness برای Discovery، SEO و merchandising؛ فقط بر اساس داده‌های authoritative فعلی."
      />
      <div className="metric-grid">
        <Metric label="برند فعال" value={data.activeBrands} />
        <Metric label="کتگوری فعال" value={data.activeCategories} />
        <Metric label="محصول منتشرشده" value={data.publishedProducts} />
        <Metric
          label="Discovery-ready"
          value={data.discoverableProducts}
          tone={data.discoverableProducts ? 'good' : 'neutral'}
        />
      </div>

      <div className="dashboard-columns">
        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>پوشش Discovery</h2>
              <p>ترکیب انتشار، تصویر اصلی و route قابل index.</p>
            </div>
          </div>
          <div className="progress-row">
            <span>محصولات Discovery-ready</span>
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
              <dt>محصول دارای تصویر اصلی</dt>
              <dd>{formatNumber.format(data.productsWithPrimaryMedia)}</dd>
            </div>
            <div>
              <dt>محصول تأییدشده برای فروش</dt>
              <dd>{formatNumber.format(data.approvedProducts)}</dd>
            </div>
          </dl>
        </section>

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
                label: 'محصول منتشرشده ولی Discovery-ready نیست',
                value: Math.max(0, data.publishedProducts - data.discoverableProducts),
                href: '/catalog/products',
                tone: 'warning',
              },
            ]}
          />
        </section>
      </div>

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>عملیات مارکتینگ و Merchandising</h2>
            <p>ورودی مستقیم به ابزارهای فعالی که اکنون Domain و API معتبر دارند.</p>
          </div>
        </div>
        <div className="capability-grid">
          <Link
            className="capability-card capability-card--ready"
            to="/merchandising/home-template"
          >
            <span>Homepage</span>
            <b>مدیریت صفحه اصلی</b>
            <small>ترتیب و نوع سکشن‌ها، Draft و Publish</small>
            <em>فعال</em>
          </Link>
          <Link className="capability-card capability-card--ready" to="/merchandising/collections">
            <span>Merchandising</span>
            <b>پروداکت کالکشن‌ها</b>
            <small>Manual / CSV / Brand / Category / Discount / Sort</small>
            <em>فعال</em>
          </Link>
          <Link className="capability-card capability-card--ready" to="/merchandising/banners">
            <span>Content</span>
            <b>مدیریت بنرها</b>
            <small>Media، مقصد داخلی، lifecycle و استفاده در Home</small>
            <em>فعال</em>
          </Link>
          <Link className="capability-card capability-card--ready" to="/merchandising/landings">
            <span>Content</span>
            <b>مدیریت لندینگ‌ها</b>
            <small>Landing Row و مقصدهای محتوایی فروشگاه</small>
            <em>فعال</em>
          </Link>
          <article className="capability-card">
            <span>Growth</span>
            <b>کمپین و پروموشن</b>
            <small>نیازمند Promotion domain، attribution و event tracking معتبر</small>
            <em>Domain pending</em>
          </article>
        </div>
      </section>

      <section className="panel-card panel-card--notice">
        <h2>Campaign Analytics</h2>
        <p>
          Impression، CTR، Conversion و ROAS بعد از تعریف Promotion/Campaign domain و event tracking
          معتبر فعال می‌شوند؛ فعلاً هیچ metric ساختگی نمایش داده نمی‌شود.
        </p>
      </section>
    </>
  );
}
