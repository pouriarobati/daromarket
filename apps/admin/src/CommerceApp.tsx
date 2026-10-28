import { CategoryImageField, categoryImageChange } from './catalog/CategoryImageField.js';
import { AdminWeightWarningToast } from './catalog/AdminWeightWarningToast.js';
import { missingWeightWarning, missingWeightBulkWarning } from './catalog/weightWarning.js';
import { stockCountDelta } from './catalog/stock-count.js';
import { ActionForm, Field, errorText } from './forms/ActionForm.js';
import { expandEditorAnchor } from './forms/expandEditorDetails.js';
export { ActionForm, Field } from './forms/ActionForm.js';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useLocation, useParams, useNavigate } from 'react-router';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from './api.js';
import { latinDigits } from './digits.js';
import { loadAdminSession, type AdminSessionState } from './auth/session.js';
const AdminLogin = lazy(() =>
  import('./auth/AdminLogin.js').then((module) => ({ default: module.AdminLogin })),
);
const ShippingWeightBulk = lazy(() =>
  import('./catalog/ShippingWeightBulk.js').then((module) => ({
    default: module.ShippingWeightBulk,
  })),
);
import { collectCursorPages } from './catalog/reference-pages.js';
import { AdminShell } from './AdminShell.js';
const OverviewDashboard = lazy(() =>
  import('./Dashboards.js').then((module) => ({ default: module.OverviewDashboard })),
);
const AnalyticsDashboard = lazy(() =>
  import('./Dashboards.js').then((module) => ({ default: module.AnalyticsDashboard })),
);
const MarketingDashboard = lazy(() =>
  import('./Dashboards.js').then((module) => ({ default: module.MarketingDashboard })),
);
const ProductQuickViewPreview = lazy(() =>
  import('./catalog/ProductQuickViewPreview.js').then((module) => ({
    default: module.ProductQuickViewPreview,
  })),
);
const BrandEditor = lazy(() =>
  import('./merchandising/BrandEditor.js').then((module) => ({ default: module.BrandEditor })),
);
const CollectionsAdmin = lazy(() =>
  import('./merchandising/CollectionsAdmin.js').then((module) => ({
    default: module.CollectionsAdmin,
  })),
);
const MerchandisingRulesAdmin = lazy(() =>
  import('./merchandising/MerchandisingRulesAdmin.js').then((module) => ({
    default: module.MerchandisingRulesAdmin,
  })),
);
const BannerAdmin = lazy(() =>
  import('./merchandising/ContentResources.js').then((module) => ({
    default: module.BannerAdmin,
  })),
);
const LandingAdmin = lazy(() =>
  import('./merchandising/ContentResources.js').then((module) => ({
    default: module.LandingAdmin,
  })),
);
const BannerListsAdmin = lazy(() =>
  import('./merchandising/BannerListsAdmin.js').then((module) => ({
    default: module.BannerListsAdmin,
  })),
);
const HomeTemplateEditor = lazy(() =>
  import('./merchandising/HomeTemplateEditor.js').then((module) => ({
    default: module.HomeTemplateEditor,
  })),
);
const PromotionsAdmin = lazy(() =>
  import('./marketing/PromotionsAdmin.js').then((module) => ({
    default: module.PromotionsAdmin,
  })),
);
const FeatureFlagsAdmin = lazy(() =>
  import('./marketing/FeatureFlagsAdmin.js').then((module) => ({
    default: module.FeatureFlagsAdmin,
  })),
);
const CategoryRankingAdmin = lazy(() =>
  import('./catalog/CategoryRankingAdmin.js').then((module) => ({
    default: module.CategoryRankingAdmin,
  })),
);
const ProductPresentationLibrary = lazy(() =>
  import('./catalog/ProductPresentationLibrary.js').then((module) => ({
    default: module.ProductPresentationLibrary,
  })),
);
const ProductPresentationSelector = lazy(() =>
  import('./catalog/ProductPresentationSelector.js').then((module) => ({
    default: module.ProductPresentationSelector,
  })),
);
const ReviewsAdmin = lazy(() =>
  import('./content/ReviewsAdmin.js').then((module) => ({
    default: module.ReviewsAdmin,
  })),
);
const ArticlesAdmin = lazy(() =>
  import('./content/ArticlesAdmin.js').then((module) => ({
    default: module.ArticlesAdmin,
  })),
);
const OrdersAdmin = lazy(() =>
  import('./OrdersAdmin.js').then((module) => ({ default: module.OrdersAdmin })),
);
const PaymentsAdmin = lazy(() =>
  import('./PaymentsAdmin.js').then((module) => ({ default: module.PaymentsAdmin })),
);
const ShipmentsAdmin = lazy(() =>
  import('./shipping/ShipmentsAdmin.js').then((module) => ({ default: module.ShipmentsAdmin })),
);
const ShippingAdmin = lazy(() =>
  import('./shipping/ShippingAdmin.js').then((module) => ({ default: module.ShippingAdmin })),
);
const ConfigurationCenter = lazy(() =>
  import('./settings/ConfigurationCenter.js').then((module) => ({
    default: module.ConfigurationCenter,
  })),
);
const SmsManagement = lazy(() =>
  import('./marketing/SmsManagement.js').then((m) => ({ default: m.SmsManagement })),
);
const NotificationCenter = lazy(() =>
  import('./NotificationCenter.js').then((module) => ({
    default: module.NotificationCenter,
  })),
);
const Customer360 = lazy(() =>
  import('./Customer360.js').then((module) => ({ default: module.Customer360 })),
);
const ImportExportCenter = lazy(() =>
  import('./operations/ImportExportCenter.js').then((module) => ({
    default: module.ImportExportCenter,
  })),
);
const CatalogDataQualityCenter = lazy(() =>
  import('./operations/CatalogDataQualityCenter.js').then((module) => ({
    default: module.CatalogDataQualityCenter,
  })),
);
const ReconciliationDashboard = lazy(() =>
  import('./operations/ReconciliationDashboard.js').then((module) => ({
    default: module.ReconciliationDashboard,
  })),
);
const SeoControlCenter = lazy(() =>
  import('./seo/SeoControlCenter.js').then((module) => ({
    default: module.SeoControlCenter,
  })),
);
const InventoryLedger = lazy(() =>
  import('./inventory/InventoryLedger.js').then((module) => ({
    default: module.InventoryLedger,
  })),
);
const PricingCenter = lazy(() =>
  import('./pricing/PricingCenter.js').then((module) => ({
    default: module.PricingCenter,
  })),
);
const CheckoutPolicyAdmin = lazy(() =>
  import('./settings/CheckoutPolicyAdmin.js').then((module) => ({
    default: module.CheckoutPolicyAdmin,
  })),
);
const ErrorMonitoringCenter = lazy(() =>
  import('./operations/ErrorMonitoringCenter.js').then((module) => ({
    default: module.ErrorMonitoringCenter,
  })),
);
const AuditLogCenter = lazy(() =>
  import('./operations/AuditLogCenter.js').then((module) => ({
    default: module.AuditLogCenter,
  })),
);
const JobOperations = lazy(() =>
  import('./operations/JobOperations.js').then((module) => ({
    default: module.JobOperations,
  })),
);
const AccessControl = lazy(() =>
  import('./AccessControl.js').then((module) => ({ default: module.AccessControl })),
);
import {
  AdminFileInput,
  PaginationControls,
  SearchToolbar,
  StatusBadge,
} from './merchandising/AdminUi.js';
type S = components['schemas'];

async function allBrandReferences(): Promise<S['BrandAdmin'][]> {
  return collectCursorPages((cursor) =>
    api.call('admin.brand.list', {
      query: { limit: 100, ...(cursor ? { cursor } : {}) },
    }),
  );
}

async function allCategoryReferences(
  kind: 'all' | 'root' | 'subcategory' = 'all',
): Promise<S['CategoryAdmin'][]> {
  return collectCursorPages((cursor) =>
    api.call('admin.category.list', {
      query: { limit: 100, kind, ...(cursor ? { cursor } : {}) },
    }),
  );
}

async function categoryStructureVersion(): Promise<string> {
  const result = await api.request('admin.category.list', { query: { limit: 1, kind: 'root' } });
  const version = result.headers.get('x-owner-version') ?? '';
  if (!version) throw new Error('Category structure version unavailable');
  return version;
}

async function allCategoryReferencesWithOwnerVersion(
  kind: 'all' | 'root' | 'subcategory' = 'all',
): Promise<{ items: S['CategoryAdmin'][]; ownerVersion: string }> {
  let ownerVersion = '';
  const items = await collectCursorPages(async (cursor) => {
    const result = await api.request('admin.category.list', {
      query: { limit: 100, kind, ...(cursor ? { cursor } : {}) },
    });
    ownerVersion ||= result.headers.get('x-owner-version') ?? '';
    return result.body;
  });
  return { items, ownerVersion };
}

const reason = 'Staff catalog maintenance';
function text(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === 'string' ? value.trim() : '';
}
function productSlugFromPath(path: string) {
  try {
    const segments = decodeURIComponent(path).split('/').filter(Boolean);
    return segments[0] === 'product' ? (segments[1] ?? '') : '';
  } catch {
    return '';
  }
}
export function CommerceApp() {
  const [sessionState, setSessionState] = useState<AdminSessionState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [failure, setFailure] = useState('');
  const { id } = useParams();
  const location = useLocation();
  useEffect(() => {
    let active = true;
    setSessionState({ status: 'loading' });
    void loadAdminSession(
      () => api.call('admin.identity.session'),
      () => api.csrf(),
    ).then((next) => {
      if (active) setSessionState(next);
    });
    return () => {
      active = false;
    };
  }, [attempt]);
  if (sessionState.status === 'loading')
    return (
      <main>
        <h1>Daromarket Admin</h1>
        <p role="status">در حال بررسی نشست…</p>
      </main>
    );
  if (sessionState.status === 'error')
    return (
      <main>
        <h1>Daromarket Admin</h1>
        <p role="alert">بررسی نشست انجام نشد. لطفاً دوباره تلاش کنید.</p>
        <button
          type="button"
          onClick={() => {
            setSessionState({ status: 'loading' });
            setAttempt((value) => value + 1);
          }}
        >
          تلاش مجدد
        </button>
      </main>
    );
  if (sessionState.status === 'unauthenticated')
    return (
      <Suspense
        fallback={
          <main>
            <p role="status">در حال بارگذاری…</p>
          </main>
        }
      >
        <AdminLogin
          onAuthenticated={(session) => setSessionState({ status: 'authenticated', session })}
        />
      </Suspense>
    );
  const session = sessionState.session;
  const page =
    location.pathname === '/operations/import-export' ? (
      <ImportExportCenter capabilities={session.capabilities} />
    ) : location.pathname === '/operations/data-quality' ? (
      <CatalogDataQualityCenter />
    ) : location.pathname === '/operations/reconciliation' ? (
      <ReconciliationDashboard capabilities={session.capabilities} />
    ) : location.pathname === '/seo' ? (
      <SeoControlCenter capabilities={session.capabilities} />
    ) : location.pathname === '/inventory/ledger' ? (
      <InventoryLedger />
    ) : location.pathname === '/pricing' ? (
      <PricingCenter capabilities={session.capabilities} />
    ) : location.pathname === '/settings/checkout' ? (
      <CheckoutPolicyAdmin capabilities={session.capabilities} />
    ) : location.pathname === '/operations/errors' ? (
      session.capabilities.includes('audit.read') ? (
        <ErrorMonitoringCenter />
      ) : (
        <p role="alert">مجوز مشاهدهٔ گزارش خطاها را ندارید.</p>
      )
    ) : location.pathname === '/operations/audit' ? (
      <AuditLogCenter />
    ) : location.pathname === '/operations/jobs' ? (
      <JobOperations capabilities={session.capabilities} />
    ) : location.pathname === '/access' ? (
      <AccessControl capabilities={session.capabilities} />
    ) : location.pathname === '/analytics' ? (
      <AnalyticsDashboard />
    ) : location.pathname === '/marketing' ? (
      <MarketingDashboard />
    ) : location.pathname === '/settings/configuration' ? (
      <ConfigurationCenter capabilities={session.capabilities} />
    ) : location.pathname === '/marketing/sms' ? (
      <SmsManagement capabilities={session.capabilities} />
    ) : location.pathname === '/notifications' ? (
      <NotificationCenter />
    ) : location.pathname === '/content/articles/new' ? (
      <ArticlesAdmin creating capabilities={session.capabilities} />
    ) : location.pathname === '/content/articles' ? (
      <ArticlesAdmin capabilities={session.capabilities} />
    ) : location.pathname.startsWith('/content/articles/') && id ? (
      <ArticlesAdmin articleId={id} capabilities={session.capabilities} />
    ) : location.pathname === '/content/reviews' ? (
      <ReviewsAdmin capabilities={session.capabilities} />
    ) : location.pathname.startsWith('/content/reviews/') && id ? (
      <ReviewsAdmin id={id} capabilities={session.capabilities} />
    ) : location.pathname === '/customers' ? (
      <Customer360 capabilities={session.capabilities} />
    ) : location.pathname.startsWith('/customers/') && id ? (
      <Customer360 id={id} capabilities={session.capabilities} />
    ) : location.pathname === '/shipments' ? (
      <ShipmentsAdmin />
    ) : location.pathname === '/shipping' ? (
      <ShippingAdmin capabilities={session.capabilities} />
    ) : location.pathname === '/payments' ? (
      <PaymentsAdmin />
    ) : location.pathname.startsWith('/payments/') && id ? (
      <PaymentsAdmin id={id} />
    ) : location.pathname === '/orders' ? (
      <OrdersAdmin capabilities={session.capabilities} />
    ) : location.pathname.startsWith('/orders/') && id ? (
      <OrdersAdmin id={id} capabilities={session.capabilities} />
    ) : location.pathname === '/marketing/promotions' ? (
      <PromotionsAdmin capabilities={session.capabilities} />
    ) : location.pathname === '/marketing/promotions/new' ? (
      <PromotionsAdmin capabilities={session.capabilities} create />
    ) : location.pathname.startsWith('/marketing/promotions/') && id ? (
      <PromotionsAdmin id={id} capabilities={session.capabilities} />
    ) : location.pathname === '/marketing/feature-flags' ? (
      <FeatureFlagsAdmin capabilities={session.capabilities} />
    ) : location.pathname === '/marketing/feature-flags/new' ? (
      <FeatureFlagsAdmin capabilities={session.capabilities} create />
    ) : location.pathname.startsWith('/marketing/feature-flags/') && id ? (
      <FeatureFlagsAdmin id={id} capabilities={session.capabilities} />
    ) : location.pathname === '/merchandising/home-template' ? (
      <HomeTemplateEditor capabilities={session.capabilities} />
    ) : location.pathname === '/merchandising/collections' ? (
      <CollectionsAdmin capabilities={session.capabilities} />
    ) : location.pathname === '/merchandising/rules' ? (
      <MerchandisingRulesAdmin capabilities={session.capabilities} />
    ) : location.pathname === '/merchandising/collections/new' ? (
      <CollectionsAdmin capabilities={session.capabilities} create />
    ) : location.pathname.startsWith('/merchandising/collections/') && id ? (
      <CollectionsAdmin id={id} capabilities={session.capabilities} />
    ) : location.pathname === '/merchandising/banners' ? (
      <BannerAdmin capabilities={session.capabilities} />
    ) : location.pathname === '/merchandising/banners/new' ? (
      <BannerAdmin capabilities={session.capabilities} create />
    ) : location.pathname.startsWith('/merchandising/banners/') && id ? (
      <BannerAdmin capabilities={session.capabilities} id={id} />
    ) : location.pathname === '/merchandising/banner-lists' ? (
      <BannerListsAdmin capabilities={session.capabilities} />
    ) : location.pathname === '/merchandising/banner-lists/new' ? (
      <BannerListsAdmin capabilities={session.capabilities} create />
    ) : location.pathname.startsWith('/merchandising/banner-lists/') && id ? (
      <BannerListsAdmin capabilities={session.capabilities} id={id} />
    ) : location.pathname === '/merchandising/landings' ? (
      <LandingAdmin capabilities={session.capabilities} />
    ) : location.pathname === '/merchandising/landings/new' ? (
      <LandingAdmin capabilities={session.capabilities} create />
    ) : location.pathname.startsWith('/merchandising/landings/') && id ? (
      <LandingAdmin capabilities={session.capabilities} id={id} />
    ) : location.pathname === '/catalog/product-presentation' ? (
      <ProductPresentationLibrary capabilities={session.capabilities} />
    ) : location.pathname === '/catalog/products/new' ? (
      <ProductCreate capabilities={session.capabilities} />
    ) : location.pathname === '/catalog/categories/new' ? (
      <CategoryCreate capabilities={session.capabilities} />
    ) : location.pathname === '/catalog/subcategories/new' ? (
      <SubcategoryCreate capabilities={session.capabilities} />
    ) : /^\/catalog\/categories\/[^/]+\/ranking$/.test(location.pathname) && id ? (
      <CategoryRankingAdmin categoryId={id} capabilities={session.capabilities} />
    ) : location.pathname.startsWith('/catalog/categories/') && id ? (
      <CategoryEditor id={id} capabilities={session.capabilities} />
    ) : location.pathname === '/catalog/brands/new' ? (
      <BrandEditor capabilities={session.capabilities} />
    ) : location.pathname.startsWith('/catalog/brands/') && id ? (
      <BrandEditor id={id} capabilities={session.capabilities} />
    ) : location.pathname === '/catalog/brands' ? (
      <Catalog capabilities={session.capabilities} section="brands" />
    ) : location.pathname === '/catalog/categories' ? (
      <Catalog capabilities={session.capabilities} section="categories" />
    ) : location.pathname === '/catalog/products' ? (
      <Catalog capabilities={session.capabilities} section="products" />
    ) : location.pathname.startsWith('/products/') && id ? (
      <ProductEditor key={id} id={id} capabilities={session.capabilities} />
    ) : (
      <OverviewDashboard capabilities={session.capabilities} />
    );
  return (
    <AdminShell
      capabilities={session.capabilities}
      failure={failure}
      onLogout={() =>
        void api.call('admin.identity.logout', { body: {} }).then(
          () => {
            setSessionState({ status: 'unauthenticated' });
          },
          () => setFailure('خروج انجام نشد؛ دوباره تلاش کنید.'),
        )
      }
    >
      <Suspense
        key={location.pathname}
        fallback={
          <div className="empty-state" role="status" aria-live="polite">
            در حال بارگذاری بخش مدیریت…
          </div>
        }
      >
        {page}
      </Suspense>
    </AdminShell>
  );
}

function productLines(value: FormDataEntryValue | null): string[] {
  return typeof value === 'string'
    ? value
        .split(/\r?\n/)
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
}

function quickViewFromForm(
  data: FormData,
  definitions: S['ProductPresentationDefinitionView'][],
): S['ProductQuickViewPresentation'] {
  const byId = new Map(definitions.map((definition) => [definition.id, definition]));
  let legacy: Pick<S['ProductQuickViewPresentation'], 'tags' | 'facts' | 'labels'> = {
    tags: [],
    facts: [],
    labels: [],
  };
  const legacyRaw = text(data, 'quickLegacyPresentation');
  if (legacyRaw)
    try {
      legacy = JSON.parse(legacyRaw) as typeof legacy;
    } catch {
      legacy = { tags: [], facts: [], labels: [] };
    }

  const selectedItems = (
    fieldName: string,
    valuePrefix: string,
    kind: 'tag' | 'marketing_label',
  ): S['ProductQuickViewItem'][] =>
    data
      .getAll(fieldName)
      .filter((value): value is string => typeof value === 'string')
      .flatMap((id) => {
        const definition = byId.get(id);
        if (!definition || definition.kind !== kind || definition.status !== 'active') return [];
        const rawValue = text(data, valuePrefix + id);
        return [
          {
            definitionId: definition.id,
            label: definition.name,
            iconKey: definition.iconKey,
            value: definition.valueMode === 'text' ? rawValue || null : null,
          },
        ];
      });

  const facts = data
    .getAll('quickFactDefinition')
    .filter((value): value is string => typeof value === 'string')
    .flatMap((id): S['ProductQuickViewFact'][] => {
      const definition = byId.get(id);
      if (!definition || definition.kind !== 'fact' || definition.status !== 'active') return [];
      const value = text(data, 'quickFactValue:' + id);
      return value
        ? [
            {
              definitionId: definition.id,
              label: definition.name,
              iconKey: definition.iconKey,
              value,
            },
          ]
        : [];
    });

  return {
    tags: [...legacy.tags, ...selectedItems('quickTagDefinition', 'quickTagValue:', 'tag')].slice(
      0,
      8,
    ),
    facts: [...legacy.facts, ...facts].slice(0, 4),
    benefits: productLines(data.get('quickBenefits')).slice(0, 8),
    labels: [
      ...legacy.labels,
      ...selectedItems('quickMarketingDefinition', 'quickMarketingValue:', 'marketing_label'),
    ].slice(0, 4),
  };
}

function quickViewTextarea(items: string[] | undefined): string {
  return (items ?? []).join('\n');
}

function ProductCreate({ capabilities: caps }: { capabilities: string[] }) {
  const navigate = useNavigate();
  const [brands, setBrands] = useState<S['BrandAdmin'][]>([]);
  const [subcategories, setSubcategories] = useState<S['CategoryAdmin'][]>([]);
  const [error, setError] = useState('');
  const [previewDraft, setPreviewDraft] = useState<Record<string, string>>({});
  const [presentationDefinitions, setPresentationDefinitions] = useState<
    S['ProductPresentationDefinitionView'][]
  >([]);
  const [presentationDraft, setPresentationDraft] = useState<
    Pick<S['ProductQuickViewPresentation'], 'tags' | 'facts' | 'labels'>
  >({ tags: [], facts: [], labels: [] });
  const can = (code: string) => caps.includes(code);
  const canOnboard =
    can('catalog.product.create') &&
    can('catalog.sku.manage') &&
    can('pricing.change') &&
    can('inventory.adjust');

  useEffect(() => {
    void Promise.all([
      can('catalog.brand.read') ? allBrandReferences() : Promise.resolve([] as S['BrandAdmin'][]),
      can('catalog.category.read')
        ? allCategoryReferences('subcategory')
        : Promise.resolve([] as S['CategoryAdmin'][]),
      can('catalog.product.read')
        ? api
            .call('admin.catalog-presentation.list', { query: { status: 'active' } })
            .then((r) => r.items)
        : Promise.resolve([] as S['ProductPresentationDefinitionView'][]),
    ]).then(
      ([brandItems, categoryItems, presentationItems]) => {
        setBrands(brandItems);
        setSubcategories(categoryItems);
        setPresentationDefinitions(presentationItems);
      },
      () => setError('دریافت اطلاعات اولیه انجام نشد.'),
    );
  }, []);

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">
            <Link to="/catalog/products">محصولات</Link> / ایجاد
          </p>
          <h1>ایجاد محصول</h1>
          <p>
            محصول همراه با SKU، قیمت، موجودی اولیه و نشانی SEO از عنوان محصول در یک عملیات اتمیک
            ساخته می‌شود.
          </p>
        </div>
        <Link className="button" to="/catalog/products">
          بازگشت به لیست
        </Link>
      </div>
      {error && <p role="alert">{error}</p>}
      {canOnboard ? (
        <div
          className="product-create-workspace"
          onInput={(event) => {
            const target = event.target as
              HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
            if (target.name)
              setPreviewDraft((current) => ({ ...current, [target.name]: target.value }));
          }}
          onChange={(event) => {
            const target = event.target as
              HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
            if (target.name)
              setPreviewDraft((current) => ({ ...current, [target.name]: target.value }));
          }}
        >
          <ActionForm
            className="editor-form"
            label="ایجاد محصول"
            action={async (d) => {
              const brandId = text(d, 'brandId');
              const subcategoryId = text(d, 'subcategoryId');
              const created = await api.call('admin.product.onboard', {
                body: {
                  title: text(d, 'title'),
                  priceToman: text(d, 'priceToman'),
                  initialStock: text(d, 'initialStock'),
                  ...(text(d, 'weightG') || text(d, 'weightEvidenceSource')
                    ? {
                        weightG: text(d, 'weightG'),
                        weightEvidenceSource: text(d, 'weightEvidenceSource'),
                      }
                    : {}),
                  description: text(d, 'description') || null,
                  quickView: quickViewFromForm(d, presentationDefinitions),
                  brandId: brandId || null,
                  subcategoryId: subcategoryId || null,
                  saleChannelMode: text(d, 'saleChannelMode') as S['SaleChannelMode'],
                  active: d.get('active') === 'on',
                },
              });
              await navigate('/products/' + created.product.id);
            }}
          >
            <details
              className="editor-section editor-section--collapsible product-form-section"
              open
            >
              <summary className="editor-section__heading">
                <div>
                  <h2>اطلاعات اصلی</h2>
                  <p>
                    فقط عنوان برای هویت محصول ضروری است؛ اطلاعات تکمیلی را می‌توانید بعداً ویرایش
                    کنید.
                  </p>
                </div>
                <span className="product-form-step">۱</span>
              </summary>
              <div className="form-grid">
                <Field name="title" label="عنوان محصول" />
                <label className="switch-control">
                  <input type="checkbox" name="active" defaultChecked />
                  <span>فعال در فروشگاه</span>
                </label>
              </div>
            </details>

            <details
              className="editor-section editor-section--collapsible product-form-section"
              open
            >
              <summary className="editor-section__heading">
                <div>
                  <h2>فروش و موجودی</h2>
                  <p>قیمت را به تومان وارد کنید.</p>
                </div>
                <span className="product-form-step">۲</span>
              </summary>
              <div className="form-grid product-commerce-grid">
                <label>
                  قیمت پایه (تومان)
                  <input
                    name="priceToman"
                    type="text"
                    inputMode="numeric"
                    pattern="[1-9][0-9]*"
                    required
                  />
                  <small>اجباری</small>
                </label>
                <label>
                  موجودی اولیه (عدد)
                  <input
                    name="initialStock"
                    type="text"
                    inputMode="numeric"
                    pattern="0|[1-9][0-9]*"
                    maxLength={19}
                    defaultValue="0"
                    required
                  />
                  <small>صفر مجاز است؛ بعد از فروش به‌صورت خودکار به‌روزرسانی می‌شود.</small>
                </label>
                <label>
                  وزن ناخالص بسته (گرم)
                  <input name="weightG" type="number" min="0.001" max="30000" step="0.001" />
                  <small>
                    اختیاری هنگام ایجاد و فعال‌سازی؛ اگر ثبت شود باید وزن ناخالص واقعی و بیشتر از
                    صفر باشد.
                  </small>
                </label>
                <label>
                  منبع تأیید وزن
                  <input
                    name="weightEvidenceSource"
                    type="text"
                    minLength={8}
                    maxLength={500}
                    placeholder="اندازه‌گیری انبار یا سند تأمین‌کننده"
                  />
                  <small>
                    فقط هنگام ثبت وزن اجباری است. برای ارسال مرسوله، وزن تأییدشده باید بعداً تکمیل
                    شود.
                  </small>
                </label>
                <label>
                  کانال فروش
                  <select name="saleChannelMode" defaultValue="" required>
                    <option value="" disabled>
                      انتخاب کنید
                    </option>
                    <option value="online_and_in_store">فروش آنلاین + حضوری</option>
                    <option value="in_store_only">فقط خرید حضوری</option>
                    <option value="inherit_from_category">پیروی از کتگوری اصلی</option>
                  </select>
                  <small>
                    انتخاب اجباری است؛ حالت پیروی از کتگوری فقط با ساب‌کتگوری اصلی معتبر است.
                  </small>
                </label>
              </div>
            </details>

            <details className="editor-section product-form-section product-form-optional">
              <summary>
                <span>
                  <b>اطلاعات تکمیلی</b>
                  <small>اختیاری — برند، ساب‌کتگوری و توضیحات</small>
                </span>
                <span className="product-form-step">۳</span>
              </summary>
              <div className="form-grid">
                <label>
                  برند (اختیاری)
                  <select name="brandId">
                    <option value="">بدون برند</option>
                    {brands
                      .filter((b) => b.status === 'active')
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  ساب‌کتگوری (اختیاری)
                  <select name="subcategoryId">
                    <option value="">بدون ساب‌کتگوری</option>
                    {subcategories
                      .filter((c) => c.status === 'active' && c.parentId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
            </details>

            <details
              className="editor-section editor-section--collapsible product-form-section"
              open
            >
              <summary className="editor-section__heading">
                <div>
                  <h2>نمایش در کوییک PDP</h2>
                  <p>
                    تگ‌ها، مشخصات کلیدی، مزایا و لیبل‌ها مستقل از عنوان و زیرعنوان مدیریت می‌شوند.
                  </p>
                </div>
                <span className="product-form-step">۴</span>
              </summary>
              <div className="form-grid quick-pdp-fields">
                <section className="quick-pdp-editor-block form-grid__full">
                  <div className="quick-pdp-editor-block__heading">
                    <b>۱. زیرعنوان / توضیح کوتاه</b>
                    <small>لاین زیر عنوان اصلی در کوییک PDP</small>
                  </div>
                  <label>
                    متن زیرعنوان
                    <textarea
                      name="description"
                      rows={3}
                      maxLength={4000}
                      placeholder={'مناسب موهای ضعیف و مستعد ریزش'}
                    />
                    <small>اگر چند خط وارد شود، هر خط جداگانه نمایش داده می‌شود.</small>
                  </label>
                </section>

                <ProductPresentationSelector
                  definitions={presentationDefinitions}
                  onChange={setPresentationDraft}
                />

                <section className="quick-pdp-editor-block form-grid__full">
                  <div className="quick-pdp-editor-block__heading">
                    <b>۴. ویژگی‌ها و مزایا</b>
                    <small>توضیحات اسکن‌پذیر و چندخطی محصول</small>
                  </div>
                  <label>
                    ویژگی‌ها و مزایا
                    <textarea
                      name="quickBenefits"
                      rows={6}
                      maxLength={2000}
                      placeholder={
                        'کمک به کاهش ریزش مو و تقویت فولیکول‌ها\nحاوی بیوتین، کافئین و نیاسینامید\nمناسب استفاده روزانه'
                      }
                    />
                    <small>
                      هر خط یک مزیت و در کوییک PDP روی خط مستقل نمایش داده می‌شود؛ حداکثر ۸ مورد.
                    </small>
                  </label>
                </section>
              </div>
            </details>

            <ProductQuickViewPreview
              title={previewDraft.title ?? ''}
              subtitle={previewDraft.description ?? ''}
              category={(() => {
                const selected = subcategories.find(
                  (item) => item.id === previewDraft.subcategoryId,
                );
                return subcategories.find((item) => item.id === selected?.parentId)?.name ?? '';
              })()}
              subcategory={
                subcategories.find((item) => item.id === previewDraft.subcategoryId)?.name ?? ''
              }
              brand={brands.find((item) => item.id === previewDraft.brandId)?.name ?? ''}
              priceToman={previewDraft.priceToman ?? ''}
              quickView={{
                tags: presentationDraft.tags,
                facts: presentationDraft.facts,
                labels: presentationDraft.labels,
                benefits: (previewDraft.quickBenefits ?? '')
                  .split(/\r?\n/)
                  .map((item) => item.trim())
                  .filter(Boolean)
                  .slice(0, 8),
              }}
            />
          </ActionForm>
        </div>
      ) : (
        <div className="empty-state">
          برای ایجاد محصول به دسترسی Product Create، SKU Manage، Pricing Change و Inventory Adjust
          نیاز است.
        </div>
      )}
    </>
  );
}

function CategoryCreate({ capabilities: caps }: { capabilities: string[] }) {
  const navigate = useNavigate();
  const [structure, setStructure] = useState('');
  const [slugPreview, setSlugPreview] = useState('');
  const [error, setError] = useState('');
  const can = (code: string) => caps.includes(code);

  useEffect(() => {
    if (!can('catalog.category.read')) return;
    void categoryStructureVersion().then(setStructure, () =>
      setError('دریافت ساختار کتگوری انجام نشد.'),
    );
  }, []);

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">
            <Link to="/catalog/categories">کتگوری‌ها</Link> / ایجاد
          </p>
          <h1>ایجاد کتگوری</h1>
          <p>
            کتگوری در سطح ریشه ساخته می‌شود و والد ندارد. اسلاگ مستقیماً نشانی عمومی لیست محصولات را
            می‌سازد.
          </p>
        </div>
        <Link className="button" to="/catalog/categories">
          بازگشت به لیست
        </Link>
      </div>
      {error && <p role="alert">{error}</p>}
      {can('catalog.category.manage') && can('seo.manage') && (
        <ActionForm
          className="editor-form editor-form--compact"
          label="ایجاد کتگوری"
          action={async (d) => {
            const mediaAssetId = await categoryImageChange(d);
            const expectedStructureVersion = structure || (await categoryStructureVersion());
            await api.call('admin.category.createRoot', {
              body: {
                name: text(d, 'name'),
                ...(mediaAssetId ? { mediaAssetId } : {}),
                description: text(d, 'description') || null,
                slug: text(d, 'slug'),
                saleChannelPolicy: text(d, 'saleChannelPolicy') as S['CategorySaleChannelPolicy'],
                expectedStructureVersion,
              },
            });
            await navigate('/catalog/categories');
          }}
        >
          <details className="editor-section editor-section--collapsible">
            <summary className="editor-section__heading">
              <h2>تصویر کتگوری</h2>
            </summary>
            <CategoryImageField capabilities={caps} />
          </details>
          <details className="editor-section editor-section--collapsible" open>
            <summary className="editor-section__heading">
              <h2>اطلاعات و نشانی</h2>
            </summary>
            <div className="form-grid">
              <Field name="name" label="نام کتگوری" />
              <label>
                اسلاگ کتگوری
                <input
                  name="slug"
                  required
                  value={slugPreview}
                  onChange={(event) => setSlugPreview(event.target.value)}
                />
              </label>
              <label>
                سیاست کانال فروش
                <select name="saleChannelPolicy" defaultValue="inherit">
                  <option value="inherit">ارث‌بری از پیش‌فرض فروشگاه</option>
                  <option value="online_and_in_store">فروش آنلاین + حضوری</option>
                  <option value="in_store_only">فقط خرید حضوری</option>
                </select>
              </label>
              <label className="form-grid__full">
                توضیحات (اختیاری)
                <textarea name="description" rows={4} maxLength={4000} />
              </label>
            </div>
            <p className="muted" dir="ltr">
              نشانی عمومی: /product-category/{slugPreview.trim() || '<slug>'}/
            </p>
          </details>
        </ActionForm>
      )}
    </>
  );
}

function SubcategoryCreate({ capabilities: caps }: { capabilities: string[] }) {
  const navigate = useNavigate();
  const [roots, setRoots] = useState<S['CategoryAdmin'][]>([]);
  const [structure, setStructure] = useState('');
  const [parentId, setParentId] = useState('');
  const [slugPreview, setSlugPreview] = useState('');
  const [error, setError] = useState('');
  const can = (code: string) => caps.includes(code);

  useEffect(() => {
    if (!can('catalog.category.read')) return;
    void allCategoryReferencesWithOwnerVersion('root').then(
      ({ items, ownerVersion }) => {
        setRoots(items.filter((item) => item.status === 'active' && item.parentId === null));
        setStructure(ownerVersion);
      },
      () => setError('دریافت کتگوری‌های والد انجام نشد.'),
    );
  }, []);

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">
            <Link to="/catalog/categories">کتگوری‌ها</Link> / ساب‌کتگوری جدید
          </p>
          <h1>ایجاد ساب‌کتگوری</h1>
          <p>ساب‌کتگوری باید دقیقاً یک کتگوری ریشه‌ی فعال به‌عنوان والد داشته باشد.</p>
        </div>
        <Link className="button" to="/catalog/categories">
          بازگشت به لیست
        </Link>
      </div>
      {error && <p role="alert">{error}</p>}
      {can('catalog.category.manage') && can('seo.manage') && (
        <ActionForm
          className="editor-form editor-form--compact"
          label="ایجاد ساب‌کتگوری"
          action={async (d) => {
            const mediaAssetId = await categoryImageChange(d);
            const expectedStructureVersion = structure || (await categoryStructureVersion());
            await api.call('admin.subcategory.create', {
              body: {
                name: text(d, 'name'),
                ...(mediaAssetId ? { mediaAssetId } : {}),
                parentId: text(d, 'parentId'),
                description: text(d, 'description') || null,
                slug: text(d, 'slug'),
                saleChannelPolicy: text(d, 'saleChannelPolicy') as S['CategorySaleChannelPolicy'],
                expectedStructureVersion,
              },
            });
            await navigate('/catalog/categories');
          }}
        >
          <details className="editor-section editor-section--collapsible">
            <summary className="editor-section__heading">
              <h2>تصویر کتگوری</h2>
            </summary>
            <CategoryImageField capabilities={caps} />
          </details>
          <details className="editor-section editor-section--collapsible" open>
            <summary className="editor-section__heading">
              <h2>اطلاعات و نشانی</h2>
            </summary>
            <div className="form-grid">
              <Field name="name" label="نام ساب‌کتگوری" />
              <label>
                اسلاگ ساب‌کتگوری
                <input
                  name="slug"
                  required
                  value={slugPreview}
                  onChange={(event) => setSlugPreview(event.target.value)}
                />
              </label>
              <label>
                کتگوری والد
                <select
                  name="parentId"
                  required
                  value={parentId}
                  onChange={(event) => setParentId(event.target.value)}
                >
                  <option value="">انتخاب کتگوری</option>
                  {roots.map((root) => (
                    <option key={root.id} value={root.id}>
                      {root.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                سیاست کانال فروش
                <select name="saleChannelPolicy" defaultValue="inherit">
                  <option value="inherit">ارث‌بری از کتگوری والد</option>
                  <option value="online_and_in_store">فروش آنلاین + حضوری</option>
                  <option value="in_store_only">فقط خرید حضوری</option>
                </select>
              </label>
              <label className="form-grid__full">
                توضیحات (اختیاری)
                <textarea name="description" rows={4} maxLength={4000} />
              </label>
            </div>
            <p className="muted" dir="ltr">
              نشانی عمومی ساب‌کتگوری: /product-category/
              {roots.find((root) => root.id === parentId)?.name ?? '<category>'}/
              {slugPreview.trim() || '<subcategory>'}/
            </p>
          </details>
        </ActionForm>
      )}
    </>
  );
}

function CategoryEditor({ id, capabilities: caps }: { id: string; capabilities: string[] }) {
  const navigate = useNavigate();
  const [value, setValue] = useState<S['CategoryAdmin']>();
  const [error, setError] = useState('');
  const canManage = caps.includes('catalog.category.manage');
  const canReadRanking = caps.includes('catalog.ranking.read');
  useEffect(() => {
    void api
      .call('admin.category.get', { params: { id } })
      .then(setValue, () => setError('دریافت کتگوری انجام نشد.'));
  }, [id]);
  if (!value) return <p role={error ? 'alert' : 'status'}>{error || 'در حال دریافت…'}</p>;
  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">
            <Link to="/catalog/categories">کتگوری‌ها</Link> / ویرایش
          </p>
          <h1>{value.name}</h1>
          <StatusBadge status={value.status} />
        </div>
        {canReadRanking && value.status === 'active' && (
          <Link className="button" to={'/catalog/categories/' + id + '/ranking'}>
            Ranking محصولات
          </Link>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {canManage && value.status !== 'archived' && (
        <ActionForm
          key={value.id + value.version}
          label="ذخیره تغییرات"
          action={async (data) =>
            setValue(
              await api.call('admin.category.update', {
                params: { id },
                version: value.version,
                body: {
                  ...(await categoryImageChange(data).then((mediaAssetId) =>
                    mediaAssetId === undefined ? {} : { mediaAssetId },
                  )),
                  name: text(data, 'name'),
                  description: text(data, 'description') || null,
                  saleChannelPolicy: text(
                    data,
                    'saleChannelPolicy',
                  ) as S['CategorySaleChannelPolicy'],
                },
              }),
            )
          }
        >
          <details className="editor-section editor-section--collapsible">
            <summary className="editor-section__heading">
              <h2>تصویر کتگوری</h2>
            </summary>
            <CategoryImageField capabilities={caps} mediaAssetId={value.mediaAssetId} />
          </details>
          <details className="editor-section editor-section--collapsible" open>
            <summary className="editor-section__heading">
              <h2>اطلاعات اصلی</h2>
            </summary>
            <Field name="name" label="نام" defaultValue={value.name} />
            <label>
              سیاست کانال فروش
              <select name="saleChannelPolicy" defaultValue={value.saleChannelPolicy}>
                <option value="inherit">
                  {value.parentId ? 'ارث‌بری از کتگوری والد' : 'ارث‌بری از پیش‌فرض فروشگاه'}
                </option>
                <option value="online_and_in_store">فروش آنلاین + حضوری</option>
                <option value="in_store_only">فقط خرید حضوری</option>
              </select>
            </label>
            <label>
              توضیحات
              <textarea name="description" defaultValue={value.description ?? ''} />
            </label>
          </details>
        </ActionForm>
      )}
      {canManage && value.status === 'active' && (
        <ActionForm
          label="غیرفعال کردن"
          action={async () =>
            setValue(
              await api.call('admin.category.archive', {
                params: { id },
                version: value.version,
                body: { reason: 'Disabled from Admin' },
              }),
            )
          }
        >
          <p>این کتگوری و تمام ساب‌کتگوری‌های فعال زیرمجموعه آن غیرفعال می‌شوند.</p>
        </ActionForm>
      )}
      {canManage && value.status === 'archived' && (
        <>
          <ActionForm
            label="بازیابی از آرشیو"
            action={async () =>
              setValue(
                await api.call('admin.category.activate', {
                  params: { id },
                  version: value.version,
                  body: { reason: 'Restored from Admin' },
                }),
              )
            }
          >
            <p>
              فقط همین کتگوری فعال می‌شود. ساب‌کتگوری‌های آرشیوشده به‌صورت خودکار بازیابی نمی‌شوند.
            </p>
          </ActionForm>
          <ActionForm
            label="حذف کتگوری"
            action={async () => {
              await api.call('admin.category.delete', {
                params: { id },
                version: value.version,
                body: { reason: 'Deleted from Admin' },
              });
              await navigate('/catalog/categories');
            }}
          >
            <p>
              کتگوری و ساب‌کتگوری‌های آرشیوشده آن حذف می‌شوند. SEO Routeهای متعلق به همان‌ها نیز پاک
              می‌شوند؛ Product یا Merchandising reference همچنان مانع حذف است.
            </p>
          </ActionForm>
        </>
      )}
    </>
  );
}

function Catalog({
  capabilities: caps,
  section,
}: {
  capabilities: string[];
  section: 'products' | 'brands' | 'categories';
}) {
  const pageSize = 25;
  const [brands, setBrands] = useState<S['BrandAdmin'][]>([]),
    [categories, setCategories] = useState<S['CategoryAdmin'][]>([]),
    [products, setProducts] = useState<S['ProductAdmin'][]>([]),
    [error, setError] = useState(''),
    [search, setSearch] = useState(''),
    [productCursor, setProductCursor] = useState<string | undefined>(undefined),
    [productHistory, setProductHistory] = useState<(string | undefined)[]>([]),
    [productPage, setProductPage] = useState(1),
    [productNext, setProductNext] = useState<string | null>(null),
    [brandSearch, setBrandSearch] = useState(''),
    [brandCursor, setBrandCursor] = useState<string | undefined>(undefined),
    [brandHistory, setBrandHistory] = useState<(string | undefined)[]>([]),
    [brandPage, setBrandPage] = useState(1),
    [brandNext, setBrandNext] = useState<string | null>(null),
    [categorySearch, setCategorySearch] = useState(''),
    [categoryParentNames, setCategoryParentNames] = useState<Record<string, string>>({}),
    [categoryCursor, setCategoryCursor] = useState<string | undefined>(undefined),
    [categoryHistory, setCategoryHistory] = useState<(string | undefined)[]>([]),
    [categoryPage, setCategoryPage] = useState(1),
    [categoryNext, setCategoryNext] = useState<string | null>(null),
    [selectedProducts, setSelectedProducts] = useState<Record<string, string>>({}),
    [effectiveSaleChannelFilter, setEffectiveSaleChannelFilter] = useState<
      '' | S['EffectiveSaleChannel']
    >(''),
    [saleChannelSourceFilter, setSaleChannelSourceFilter] = useState<'' | S['SaleChannelSource']>(
      '',
    ),
    [bulkAction, setBulkAction] = useState<
      'activate' | 'deactivate' | 'set_brand' | 'set_categories' | 'set_sale_channel'
    >('activate'),
    [bulkBrandId, setBulkBrandId] = useState(''),
    [bulkCategoryIds, setBulkCategoryIds] = useState<string[]>([]),
    [bulkSaleChannelMode, setBulkSaleChannelMode] =
      useState<S['SaleChannelMode']>('online_and_in_store'),
    [bulkBusy, setBulkBusy] = useState(false),
    [bulkMessage, setBulkMessage] = useState(''),
    [categoryStructure, setCategoryStructure] = useState(''),
    [draggedCategoryId, setDraggedCategoryId] = useState<string | null>(null),
    [weightToast, setWeightToast] = useState<{ id: number; message: string } | null>(null);
  const can = (c: string) => caps.includes(c);
  function showWeightToast(message: string | null) {
    if (message) setWeightToast((current) => ({ id: (current?.id ?? 0) + 1, message }));
  }

  async function loadProducts(
    q: string,
    cursor: string | undefined,
    page: number,
    history: (string | undefined)[],
    effectiveSaleChannel = effectiveSaleChannelFilter,
    saleChannelSource = saleChannelSourceFilter,
  ) {
    const result = await api.call('admin.product.list', {
      query: {
        q,
        limit: pageSize,
        ...(cursor ? { cursor } : {}),
        ...(effectiveSaleChannel ? { effectiveSaleChannel } : {}),
        ...(saleChannelSource ? { saleChannelSource } : {}),
      },
    });
    setProducts(result.items);
    setSelectedProducts({});
    setProductCursor(cursor);
    setProductHistory(history);
    setProductPage(page);
    setProductNext(result.pageInfo.nextCursor);
    setSearch(q);
    setEffectiveSaleChannelFilter(effectiveSaleChannel);
    setSaleChannelSourceFilter(saleChannelSource);
  }
  async function resetProducts(
    q = '',
    effectiveSaleChannel = effectiveSaleChannelFilter,
    saleChannelSource = saleChannelSourceFilter,
  ) {
    await loadProducts(q, undefined, 1, [], effectiveSaleChannel, saleChannelSource);
  }
  async function nextProducts() {
    if (!productNext) return;
    await loadProducts(search, productNext, productPage + 1, [...productHistory, productCursor]);
  }
  async function previousProducts() {
    if (!productHistory.length) return;
    const history = [...productHistory];
    const cursor = history.pop();
    await loadProducts(search, cursor, productPage - 1, history);
  }

  async function loadBrands(
    q: string,
    cursor: string | undefined,
    page: number,
    history: (string | undefined)[],
  ) {
    const result = await api.call('admin.brand.list', {
      query: { q, limit: pageSize, ...(cursor ? { cursor } : {}) },
    });
    setBrands(result.items);
    setBrandCursor(cursor);
    setBrandHistory(history);
    setBrandPage(page);
    setBrandNext(result.pageInfo.nextCursor);
    setBrandSearch(q);
  }
  async function resetBrands(q = '') {
    await loadBrands(q, undefined, 1, []);
  }
  async function nextBrands() {
    if (!brandNext) return;
    await loadBrands(brandSearch, brandNext, brandPage + 1, [...brandHistory, brandCursor]);
  }
  async function previousBrands() {
    if (!brandHistory.length) return;
    const history = [...brandHistory];
    const cursor = history.pop();
    await loadBrands(brandSearch, cursor, brandPage - 1, history);
  }

  async function loadCategories(
    q: string,
    cursor: string | undefined,
    page: number,
    history: (string | undefined)[],
  ) {
    const result = await api.request('admin.category.list', {
      query: { q, limit: pageSize, ...(cursor ? { cursor } : {}) },
    });
    const pageItems = result.body.items;
    const visibleNames = new Map(pageItems.map((item) => [item.id, item.name]));
    const parentIds = [
      ...new Set(
        pageItems
          .map((item) => item.parentId)
          .filter(
            (parentId): parentId is string => Boolean(parentId) && !visibleNames.has(parentId!),
          ),
      ),
    ];
    const parents = await Promise.all(
      parentIds.map((parentId) => api.call('admin.category.get', { params: { id: parentId } })),
    );
    setCategoryParentNames(
      Object.fromEntries([
        ...pageItems.map((item) => [item.id, item.name] as const),
        ...parents.map((item) => [item.id, item.name] as const),
      ]),
    );
    setCategories(pageItems);
    setCategoryStructure(result.headers.get('x-owner-version') ?? '');
    setCategoryCursor(cursor);
    setCategoryHistory(history);
    setCategoryPage(page);
    setCategoryNext(result.body.pageInfo.nextCursor);
    setCategorySearch(q);
  }
  async function resetCategories(q = '') {
    await loadCategories(q, undefined, 1, []);
  }
  async function nextCategories() {
    if (!categoryNext) return;
    await loadCategories(categorySearch, categoryNext, categoryPage + 1, [
      ...categoryHistory,
      categoryCursor,
    ]);
  }
  async function previousCategories() {
    if (!categoryHistory.length) return;
    const history = [...categoryHistory];
    const cursor = history.pop();
    await loadCategories(categorySearch, cursor, categoryPage - 1, history);
  }

  async function refresh(productQuery = search) {
    if (section === 'products') {
      const tasks: Promise<unknown>[] = [];
      if (can('catalog.brand.read')) tasks.push(allBrandReferences().then(setBrands));
      if (can('catalog.category.read'))
        tasks.push(
          allCategoryReferencesWithOwnerVersion().then(({ items, ownerVersion }) => {
            setCategories(items);
            setCategoryStructure(ownerVersion);
          }),
        );
      if (can('catalog.product.read')) tasks.push(resetProducts(productQuery));
      await Promise.all(tasks);
    } else if (section === 'brands' && can('catalog.brand.read')) {
      await resetBrands('');
    } else if (section === 'categories' && can('catalog.category.read')) {
      await resetCategories('');
    }
  }
  const canReorderCurrentCategorySet =
    categoryHistory.length === 0 && !categoryNext && categorySearch === '';

  useEffect(() => {
    setError('');
    setSearch('');
    setEffectiveSaleChannelFilter('');
    setSaleChannelSourceFilter('');
    setBrandSearch('');
    setCategorySearch('');
    setSelectedProducts({});
    setBulkMessage('');
    if (section === 'products') setProducts([]);
    if (section === 'brands') setBrands([]);
    if (section === 'categories') setCategories([]);
    void refresh('').catch(() => setError('دریافت کاتالوگ انجام نشد.'));
  }, [section]);
  return (
    <div className={'catalog catalog--' + section}>
      {weightToast && (
        <AdminWeightWarningToast
          key={weightToast.id}
          message={weightToast.message}
          onClose={() => setWeightToast(null)}
        />
      )}
      <div className="page-header">
        <div>
          <h1>
            {section === 'products' ? 'محصولات' : section === 'brands' ? 'برندها' : 'کتگوری‌ها'}
          </h1>
          <p>
            {section === 'brands'
              ? 'مدیریت نام، نشان و صفحه برندهای فروشگاه.'
              : section === 'categories'
                ? 'مدیریت دسته‌بندی‌ها و ساختار مرور محصولات.'
                : 'مدیریت محصول، قیمت، موجودی و وضعیت فروش.'}
          </p>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <section className="catalog-products">
        <h3>محصولات</h3>
        {can('catalog.product.read') && (
          <SearchToolbar
            placeholder="جستجو در عنوان محصول"
            initialValue={search}
            onSearch={async (value) => resetProducts(value)}
            actions={
              can('catalog.product.create') ? (
                <Link className="button button--primary" to="/catalog/products/new">
                  + ایجاد محصول
                </Link>
              ) : undefined
            }
          />
        )}
        {section === 'products' && can('catalog.sku.manage') && (
          <Suspense fallback={<p role="status">دریافت ابزار ورود وزن…</p>}>
            <ShippingWeightBulk />
          </Suspense>
        )}
        {section === 'products' && can('catalog.product.read') && (
          <div className="bulk-toolbar" aria-label="فیلتر کانال فروش">
            <div>
              <b>فیلتر کانال فروش</b>
              <small>بر اساس وضعیت مؤثر و منبع policy</small>
            </div>
            <select
              aria-label="کانال فروش مؤثر"
              value={effectiveSaleChannelFilter}
              onChange={(event) =>
                void resetProducts(
                  search,
                  event.target.value as '' | S['EffectiveSaleChannel'],
                  saleChannelSourceFilter,
                ).catch(() => setError('اعمال فیلتر کانال فروش انجام نشد.'))
              }
            >
              <option value="">همه کانال‌ها</option>
              <option value="online_and_in_store">فروش آنلاین + حضوری</option>
              <option value="in_store_only">فقط خرید حضوری</option>
            </select>
            <select
              aria-label="منبع کانال فروش"
              value={saleChannelSourceFilter}
              onChange={(event) =>
                void resetProducts(
                  search,
                  effectiveSaleChannelFilter,
                  event.target.value as '' | S['SaleChannelSource'],
                ).catch(() => setError('اعمال فیلتر منبع کانال فروش انجام نشد.'))
              }
            >
              <option value="">همه منابع</option>
              <option value="product">Override محصول</option>
              <option value="primary_category">کتگوری اصلی</option>
              <option value="ancestor_category">کتگوری والد</option>
              <option value="global">پیش‌فرض فروشگاه</option>
            </select>
          </div>
        )}
        {section === 'products' && products.length > 0 && can('catalog.product.update') && (
          <details className="bulk-tools">
            <summary>عملیات گروهی محصولات</summary>
            <div className="bulk-toolbar">
              <div>
                <b>عملیات گروهی</b>
                <small>{Object.keys(selectedProducts).length} محصول انتخاب شده</small>
              </div>
              <select
                value={bulkAction}
                disabled={bulkBusy}
                onChange={(event) =>
                  setBulkAction(
                    event.target.value as
                      | 'activate'
                      | 'deactivate'
                      | 'set_brand'
                      | 'set_categories'
                      | 'set_sale_channel',
                  )
                }
              >
                <option value="activate">فعال‌سازی</option>
                <option value="deactivate">غیرفعال‌سازی</option>
                <option value="set_brand">تغییر برند</option>
                <option value="set_categories">تغییر کتگوری‌ها</option>
                <option value="set_sale_channel">تغییر کانال فروش</option>
              </select>
              {bulkAction === 'set_brand' && (
                <select
                  value={bulkBrandId}
                  disabled={bulkBusy}
                  onChange={(event) => setBulkBrandId(event.target.value)}
                >
                  <option value="">بدون برند</option>
                  {brands
                    .filter((brand) => brand.status === 'active')
                    .map((brand) => (
                      <option key={brand.id} value={brand.id}>
                        {brand.name}
                      </option>
                    ))}
                </select>
              )}
              {bulkAction === 'set_sale_channel' && (
                <select
                  value={bulkSaleChannelMode}
                  disabled={bulkBusy}
                  onChange={(event) =>
                    setBulkSaleChannelMode(event.target.value as S['SaleChannelMode'])
                  }
                >
                  <option value="online_and_in_store">فروش آنلاین + حضوری</option>
                  <option value="in_store_only">فقط خرید حضوری</option>
                  <option value="inherit_from_category">پیروی از کتگوری اصلی</option>
                </select>
              )}
              {bulkAction === 'set_categories' && (
                <select
                  multiple
                  value={bulkCategoryIds}
                  disabled={bulkBusy}
                  onChange={(event) =>
                    setBulkCategoryIds(
                      Array.from(event.currentTarget.selectedOptions, (option) => option.value),
                    )
                  }
                >
                  {categories
                    .filter((category) => category.status === 'active')
                    .map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                </select>
              )}
              {Object.keys(selectedProducts).length > 0 && (
                <button
                  type="button"
                  className="button"
                  disabled={bulkBusy}
                  onClick={() => setSelectedProducts({})}
                >
                  لغو انتخاب
                </button>
              )}
              <button
                type="button"
                className="button button--primary"
                disabled={
                  bulkBusy ||
                  Object.keys(selectedProducts).length === 0 ||
                  !can('catalog.product.update')
                }
                onClick={() => {
                  const items = Object.entries(selectedProducts).map(([id, version]) => ({
                    id,
                    version,
                  }));
                  setBulkBusy(true);
                  setBulkMessage('');
                  void api
                    .call('admin.product.bulk', {
                      body: {
                        items,
                        action: bulkAction,
                        reason: 'Bulk catalog operation from Admin',
                        ...(bulkAction === 'set_brand' ? { brandId: bulkBrandId || null } : {}),
                        ...(bulkAction === 'set_categories'
                          ? { categoryIds: bulkCategoryIds }
                          : {}),
                        ...(bulkAction === 'set_sale_channel'
                          ? { saleChannelMode: bulkSaleChannelMode }
                          : {}),
                      },
                    })
                    .then((result) => {
                      const updated = new Map(result.items.map((item) => [item.id, item]));
                      setProducts((current) => current.map((item) => updated.get(item.id) ?? item));
                      setSelectedProducts({});
                      setBulkMessage(result.count + ' محصول با موفقیت به‌روزرسانی شد.');
                      if (bulkAction === 'activate' || bulkAction === 'deactivate')
                        showWeightToast(missingWeightBulkWarning(result.items));
                    })
                    .catch((failure) =>
                      setBulkMessage(
                        failure instanceof CommerceError
                          ? errorText(failure)
                          : 'عملیات گروهی انجام نشد.',
                      ),
                    )
                    .finally(() => setBulkBusy(false));
                }}
              >
                {bulkBusy ? 'در حال اعمال…' : 'اعمال به انتخاب‌شده‌ها'}
              </button>
              {bulkMessage && <span role="status">{bulkMessage}</span>}
            </div>
          </details>
        )}
        {products.length ? (
          <div className="data-table-wrap catalog-products__table-wrap">
            <table className="data-table data-table--catalog-products">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="انتخاب همه محصولات صفحه"
                      checked={
                        products.length > 0 &&
                        products.every(
                          (product) => selectedProducts[product.id] === product.version,
                        )
                      }
                      onChange={(event) =>
                        setSelectedProducts(
                          event.target.checked
                            ? Object.fromEntries(
                                products.map((product) => [product.id, product.version]),
                              )
                            : {},
                        )
                      }
                    />
                  </th>
                  <th>محصول</th>
                  <th>فعال در فروشگاه</th>
                  <th>کانال فروش</th>
                  <th>آخرین تغییر</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr
                    key={p.id}
                    className={selectedProducts[p.id] === p.version ? 'is-selected' : undefined}
                  >
                    <td data-label="انتخاب محصول">
                      <input
                        type="checkbox"
                        aria-label={'انتخاب ' + p.title}
                        checked={selectedProducts[p.id] === p.version}
                        onChange={(event) =>
                          setSelectedProducts((current) => {
                            const next = { ...current };
                            if (event.target.checked) next[p.id] = p.version;
                            else delete next[p.id];
                            return next;
                          })
                        }
                      />
                    </td>
                    <td data-label="محصول">
                      <b>{p.title}</b>
                      <small>{p.id.slice(0, 8)}</small>
                    </td>
                    <td data-label="فعال در فروشگاه">
                      <label className="switch-control">
                        <input
                          type="checkbox"
                          checked={p.active}
                          disabled={!can('catalog.product.update')}
                          aria-label={(p.active ? 'غیرفعال کردن ' : 'فعال کردن ') + p.title}
                          onChange={(event) => {
                            const active = event.target.checked;
                            void api
                              .call('admin.product.update', {
                                params: { id: p.id },
                                version: p.version,
                                body: { active },
                              })
                              .then((updated) => {
                                setProducts((current) =>
                                  current.map((item) => (item.id === updated.id ? updated : item)),
                                );
                                showWeightToast(missingWeightWarning(updated));
                              })
                              .catch(() => setError('تغییر وضعیت محصول انجام نشد.'));
                          }}
                        />
                        <span>{p.active ? 'فعال' : 'غیرفعال'}</span>
                      </label>
                    </td>
                    <td data-label="کانال فروش">
                      <b>
                        {p.effectiveSaleChannel === 'in_store_only'
                          ? 'فقط خرید حضوری'
                          : 'آنلاین + حضوری'}
                      </b>
                      <small>
                        {p.saleChannelSource === 'product'
                          ? 'Override محصول'
                          : p.saleChannelSource === 'primary_category'
                            ? 'از کتگوری اصلی'
                            : p.saleChannelSource === 'ancestor_category'
                              ? 'از کتگوری والد'
                              : 'پیش‌فرض فروشگاه'}
                      </small>
                    </td>
                    <td data-label="آخرین تغییر">
                      {new Date(p.updatedAt).toLocaleDateString('fa-IR')}
                    </td>
                    <td data-label="عملیات">
                      <Link className="table-action" to={'/products/' + p.id}>
                        مشاهده و ویرایش
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <b>محصولی برای نمایش نیست</b>
            <span>جستجو را تغییر دهید یا یک محصول جدید بسازید.</span>
          </div>
        )}
        <PaginationControls
          page={productPage}
          canPrevious={productHistory.length > 0}
          canNext={Boolean(productNext)}
          onPrevious={() =>
            void previousProducts().catch(() => setError('دریافت صفحه قبل انجام نشد.'))
          }
          onNext={() => void nextProducts().catch(() => setError('دریافت صفحه بعد انجام نشد.'))}
        />
      </section>
      {can('catalog.brand.read') && (
        <details className="catalog-brands" open>
          <summary>برندها</summary>
          <SearchToolbar
            placeholder="جستجو در نام برند"
            initialValue={brandSearch}
            onSearch={async (value) => resetBrands(value)}
            actions={
              can('catalog.brand.manage') ? (
                <Link className="button button--primary" to="/catalog/brands/new">
                  + ایجاد برند
                </Link>
              ) : undefined
            }
          />
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>شناسه</th>
                  <th>نام برند</th>
                  <th>لوگو</th>
                  <th>وضعیت</th>
                  <th>توضیح</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                {brands.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <code>{b.id.slice(0, 8)}</code>
                    </td>
                    <td>
                      <b>{b.name}</b>
                    </td>
                    <td>{b.mediaAssetId ? 'ثبت شده' : '—'}</td>
                    <td>
                      <StatusBadge status={b.status} />
                    </td>
                    <td className="table-cell--truncate">{b.description || '—'}</td>
                    <td>
                      <Link className="table-action" to={'/catalog/brands/' + b.id}>
                        ویرایش
                      </Link>
                    </td>
                  </tr>
                ))}
                {!brands.length && (
                  <tr>
                    <td colSpan={6}>
                      <div className="table-empty">برندی پیدا نشد.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationControls
            page={brandPage}
            canPrevious={brandHistory.length > 0}
            canNext={Boolean(brandNext)}
            onPrevious={() =>
              void previousBrands().catch(() => setError('دریافت صفحه قبل برندها انجام نشد.'))
            }
            onNext={() =>
              void nextBrands().catch(() => setError('دریافت صفحه بعد برندها انجام نشد.'))
            }
          />
        </details>
      )}
      {can('catalog.category.read') && (
        <details className="catalog-categories" open>
          <summary>کتگوری‌ها و ساب‌کتگوری‌ها</summary>
          <SearchToolbar
            placeholder="جستجو در نام کتگوری یا ساب‌کتگوری"
            initialValue={categorySearch}
            onSearch={async (value) => resetCategories(value)}
            actions={
              can('catalog.category.manage') ? (
                <>
                  <Link className="button button--primary" to="/catalog/categories/new">
                    + ایجاد کتگوری
                  </Link>
                  <Link className="button" to="/catalog/subcategories/new">
                    + ایجاد ساب‌کتگوری
                  </Link>
                </>
              ) : undefined
            }
          />
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>نام</th>
                  <th>نوع</th>
                  <th>وضعیت</th>
                  <th>جایگاه</th>
                  <th>کتگوری والد</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr
                    key={c.id}
                    draggable={
                      can('catalog.category.manage') &&
                      c.status !== 'archived' &&
                      canReorderCurrentCategorySet
                    }
                    onDragStart={() => setDraggedCategoryId(c.id)}
                    onDragOver={(event) => {
                      if (canReorderCurrentCategorySet) event.preventDefault();
                    }}
                    onDrop={() => {
                      if (!canReorderCurrentCategorySet) return;
                      const dragged = categories.find((item) => item.id === draggedCategoryId);
                      if (!dragged || dragged.id === c.id || dragged.parentId !== c.parentId)
                        return;
                      const siblings = categories
                        .filter(
                          (item) => item.parentId === c.parentId && item.status !== 'archived',
                        )
                        .sort((a, b) => a.position - b.position);
                      const from = siblings.findIndex((item) => item.id === dragged.id),
                        to = siblings.findIndex((item) => item.id === c.id);
                      const ordered = [...siblings];
                      const [moved] = ordered.splice(from, 1);
                      if (!moved) return;
                      ordered.splice(to, 0, moved);
                      void api
                        .call('admin.category.move', {
                          params: { id: dragged.id },
                          version: dragged.version,
                          body: {
                            parentId: dragged.parentId,
                            expectedStructureVersion: categoryStructure,
                            oldSiblingIds: [],
                            newSiblingIds: ordered.map((item) => item.id),
                            reason: 'Reordered from Admin',
                          },
                        })
                        .then(() => refresh())
                        .catch(() => setError('تغییر جایگاه کتگوری انجام نشد.'));
                      setDraggedCategoryId(null);
                    }}
                  >
                    <td>
                      <b>{c.name}</b>
                    </td>
                    <td>{c.parentId ? 'ساب‌کتگوری' : 'کتگوری'}</td>
                    <td>
                      <StatusBadge status={c.status} />
                    </td>
                    <td>{c.position}</td>
                    <td>{c.parentId ? (categoryParentNames[c.parentId] ?? '—') : '—'}</td>
                    <td>
                      <Link className="table-action" to={'/catalog/categories/' + c.id}>
                        ویرایش / وضعیت
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!canReorderCurrentCategorySet && can('catalog.category.manage') && (
            <p className="muted">
              مرتب‌سازی Drag & Drop فقط وقتی فعال است که همه کتگوری‌ها در یک صفحه و بدون فیلتر نمایش
              داده شوند.
            </p>
          )}
          <PaginationControls
            page={categoryPage}
            canPrevious={categoryHistory.length > 0}
            canNext={Boolean(categoryNext)}
            onPrevious={() =>
              void previousCategories().catch(() =>
                setError('دریافت صفحه قبل کتگوری‌ها انجام نشد.'),
              )
            }
            onNext={() =>
              void nextCategories().catch(() => setError('دریافت صفحه بعد کتگوری‌ها انجام نشد.'))
            }
          />
        </details>
      )}
    </div>
  );
}
function ProductEditor({ id, capabilities: caps }: { id: string; capabilities: string[] }) {
  const [product, setProduct] = useState<S['ProductAdmin']>(),
    [skus, setSkus] = useState<S['SkuAdmin'][]>([]),
    [media, setMedia] = useState<S['MediaUsage'][]>([]),
    [route, setRoute] = useState<S['RouteAdmin'] | null>(null),
    [metadata, setMetadata] = useState<S['MetadataAdmin']>(),
    [error, setError] = useState(''),
    [categories, setCategories] = useState<S['CategoryAdmin'][]>([]),
    [presentationDefinitions, setPresentationDefinitions] = useState<
      S['ProductPresentationDefinitionView'][]
    >([]),
    [pending, setPending] = useState<{
      id: string;
      alt: string;
      presentationPreset: S['MediaPresentationPreset'];
      state: string;
    } | null>(null),
    [weightToast, setWeightToast] = useState<{ id: number; message: string } | null>(null);
  const can = (c: string) => caps.includes(c),
    params = { id };
  async function refresh() {
    setProduct(await api.call('admin.product.get', { params }));
    if (can('catalog.category.read')) setCategories(await allCategoryReferences());
    if (can('catalog.product.read'))
      setPresentationDefinitions(
        (await api.call('admin.catalog-presentation.list', { query: { status: 'active' } })).items,
      );
    setSkus((await api.call('admin.sku.list', { params })).items);
    if (can('media.read')) setMedia((await api.call('admin.product.media.list', { params })).items);
    if (can('seo.read'))
      try {
        const r = await api.call('admin.seo.owner', {
          query: { ownerType: 'product', ownerId: id },
        });
        setRoute(r);
        setMetadata(await api.call('admin.seo.metadata.get', { params: { id: r.id } }));
      } catch (e) {
        if (e instanceof CommerceError && e.status === 404) setRoute(null);
        else throw e;
      }
  }
  useEffect(() => {
    void refresh().catch(() => setError('دریافت محصول انجام نشد.'));
  }, [id]);
  if (!product) return <p role="status">{error || 'دریافت محصول…'}</p>;
  return (
    <>
      {weightToast && (
        <AdminWeightWarningToast
          key={weightToast.id}
          message={weightToast.message}
          onClose={() => setWeightToast(null)}
        />
      )}
      <div className="page-header product-page-header">
        <div>
          <p className="breadcrumb">
            <Link to="/catalog/products">محصولات</Link> / جزئیات محصول
          </p>
          <h1>{product.title}</h1>
          <div className="status-row">
            <StatusBadge status={product.active ? 'active' : 'inactive'} />
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refresh().catch(() => setError('تازه‌سازی انجام نشد.'))}
        >
          تازه‌سازی
        </button>
      </div>
      <nav className="section-nav" aria-label="بخش‌های محصول">
        <a href="#overview" onClick={() => expandEditorAnchor('overview')}>
          اطلاعات اصلی
        </a>
        <a href="#quick-pdp" onClick={() => expandEditorAnchor('quick-pdp')}>
          کوییک PDP
        </a>
        <a href="#skus" onClick={() => expandEditorAnchor('skus')}>
          SKUها
        </a>
        <a href="#media" onClick={() => expandEditorAnchor('media')}>
          تصاویر
        </a>
        {can('seo.read') && (
          <a href="#seo" onClick={() => expandEditorAnchor('seo')}>
            SEO
          </a>
        )}
      </nav>
      {error && <p role="alert">{error}</p>}
      {can('catalog.product.update') && (
        <ActionForm
          className="editor-form product-editor-overview"
          label="ذخیره اطلاعات اصلی"
          action={async (d) => {
            const activeChanged = (d.get('active') === 'on') !== product.active;
            const updated = await api.call('admin.product.update', {
              params,
              version: product.version,
              body: {
                ...(text(d, 'title') !== product.title ? { title: text(d, 'title') } : {}),
                ...((d.get('active') === 'on') !== product.active
                  ? { active: d.get('active') === 'on' }
                  : {}),
                ...(text(d, 'saleChannelMode') !== product.saleChannelMode
                  ? { saleChannelMode: text(d, 'saleChannelMode') as S['SaleChannelMode'] }
                  : {}),
              },
            });
            if (activeChanged) {
              const message = missingWeightWarning(updated);
              if (message) setWeightToast((current) => ({ id: (current?.id ?? 0) + 1, message }));
            }
            await refresh();
          }}
        >
          <details id="overview" className="editor-section editor-section--collapsible" open>
            <summary className="editor-section__heading">
              <div>
                <h2>اطلاعات اصلی</h2>
                <p>
                  فعال‌سازی، غیرفعال‌سازی و ویرایش اطلاعات محصول بدون وزن مجاز است. اگر وزن ارسال
                  SKU ثبت نشده باشد، بعد از تغییر وضعیت هشدار نمایش داده می‌شود. وزن معتبر برای ثبت
                  مرسوله در سرویس حمل لازم است.
                </p>
              </div>
            </summary>
            <div className="form-grid">
              <Field name="title" label="عنوان محصول" value={product.title} />
              <label className="switch-control">
                <input type="checkbox" name="active" defaultChecked={product.active} />
                <span>فعال در فروشگاه</span>
              </label>
              <label>
                کانال فروش
                <select name="saleChannelMode" defaultValue={product.saleChannelMode} required>
                  <option value="online_and_in_store">فروش آنلاین + حضوری</option>
                  <option value="in_store_only">فقط خرید حضوری</option>
                  <option value="inherit_from_category">پیروی از کتگوری اصلی</option>
                </select>
                <small>
                  وضعیت مؤثر:{' '}
                  {product.effectiveSaleChannel === 'in_store_only'
                    ? 'فقط خرید حضوری'
                    : 'فروش آنلاین + حضوری'}
                  {' · '}
                  منبع:{' '}
                  {product.saleChannelSource === 'product'
                    ? 'Override محصول'
                    : product.saleChannelSource === 'primary_category'
                      ? 'کتگوری اصلی'
                      : product.saleChannelSource === 'ancestor_category'
                        ? 'کتگوری والد'
                        : 'پیش‌فرض فروشگاه'}
                </small>
              </label>
            </div>
          </details>
        </ActionForm>
      )}
      {can('catalog.product.update') && (
        <ActionForm
          className="editor-form product-editor-overview"
          label="ذخیره نمایش کوییک PDP"
          action={async (d) => {
            await api.call('admin.product.update', {
              params,
              version: product.version,
              body: {
                shortDescription: text(d, 'description') || null,
                quickView: quickViewFromForm(d, presentationDefinitions),
              },
            });
            await refresh();
          }}
        >
          <details id="quick-pdp" className="editor-section editor-section--collapsible" open>
            <summary className="editor-section__heading">
              <div>
                <h2>نمایش در کوییک PDP</h2>
                <p>
                  زیرعنوان، تگ‌ها، مشخصات کلیدی، مزایا و لیبل‌ها مستقل از عنوان اصلی محصول مدیریت
                  می‌شوند.
                </p>
              </div>
            </summary>

            <div className="form-grid quick-pdp-fields">
              <section className="quick-pdp-editor-block form-grid__full">
                <div className="quick-pdp-editor-block__heading">
                  <b>۱. زیرعنوان / توضیح کوتاه</b>
                  <small>لاین زیر عنوان اصلی در کوییک PDP</small>
                </div>
                <label>
                  متن زیرعنوان
                  <textarea
                    name="description"
                    rows={3}
                    defaultValue={product.shortDescription ?? ''}
                    maxLength={4000}
                  />
                  <small>هر خط در کوییک PDP به‌صورت یک خط مجزا نمایش داده می‌شود.</small>
                </label>
              </section>

              <ProductPresentationSelector
                definitions={presentationDefinitions}
                initial={product.quickView}
              />

              <section className="quick-pdp-editor-block form-grid__full">
                <div className="quick-pdp-editor-block__heading">
                  <b>۴. ویژگی‌ها و مزایا</b>
                  <small>هر مزیت در یک خط مستقل</small>
                </div>
                <label>
                  ویژگی‌ها و مزایا
                  <textarea
                    name="quickBenefits"
                    rows={6}
                    defaultValue={quickViewTextarea(product.quickView?.benefits)}
                    maxLength={2000}
                  />
                  <small>هر خط یک مزیت؛ حداکثر ۸ مورد.</small>
                </label>
              </section>
            </div>
          </details>
        </ActionForm>
      )}
      {can('catalog.product.update') && can('catalog.category.read') && (
        <details className="editor-section product-editor-optional">
          <summary>
            <span>
              <b>طبقه‌بندی محصول</b>
              <small>اختیاری — تغییر ساب‌کتگوری</small>
            </span>
          </summary>
          <ActionForm
            label="یافتن ساب‌کتگوری"
            action={async (d) =>
              setCategories(
                (
                  await api.call('admin.category.list', {
                    query: { q: text(d, 'q'), limit: 100, kind: 'subcategory' },
                  })
                ).items,
              )
            }
          >
            <Field name="q" label="نام ساب‌کتگوری برای جستجو" required={false} />
          </ActionForm>
          <ActionForm
            label="ذخیره ساب‌کتگوری محصول"
            action={async (d) => {
              const category = text(d, 'category');
              await api.call('admin.product.update', {
                params,
                version: product.version,
                body: {
                  categoryIds: category ? [category] : [],
                  primaryCategoryId: category || null,
                },
              });
              await refresh();
            }}
          >
            <label>
              ساب‌کتگوری
              <select name="category" defaultValue={product.primaryCategoryId ?? ''}>
                <option value="">بدون ساب‌کتگوری</option>
                {categories
                  .filter((c) => c.status === 'active' && c.parentId !== null)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
          </ActionForm>
        </details>
      )}
      <details id="skus" className="editor-section editor-section--collapsible" open>
        <summary className="editor-section__heading">
          <div>
            <h2>فروش و موجودی</h2>
            <p>وضعیت SKU، قیمت، موجودی و تاریخچه‌های عملیاتی در این بخش مدیریت می‌شوند.</p>
          </div>
        </summary>
        {skus.map((sku) => (
          <SkuEditor key={sku.id} sku={sku} caps={caps} refresh={refresh} />
        ))}
        {can('catalog.sku.manage') && !skus.length && (
          <ActionForm
            label="ایجاد SKU"
            action={async (d) => {
              await api.call('admin.sku.create', {
                params,
                version: product.version,
                body: { code: text(d, 'code'), options: [] },
              });
              await refresh();
            }}
          >
            <Field name="code" label="کد یکتای SKU" />
          </ActionForm>
        )}
      </details>
      <details id="media" className="editor-section product-editor-optional">
        <summary>
          <span>
            <b>تصاویر محصول</b>
            <small>رسانه، ترتیب، تصویر اصلی و Alt text</small>
          </span>
        </summary>
        {media.length > 0 && can('media.manage') && (
          <ActionForm
            label="نرمال‌سازی همه تصاویر محصول"
            action={async () => {
              for (const item of media) {
                const asset = await api.call('admin.media.get', { params: { id: item.assetId } });
                await api.call('admin.media.reprocess', {
                  params: { id: item.assetId },
                  version: asset.version,
                  body: { reason: 'Normalize legacy product media' },
                });
              }
              await refresh();
            }}
          >
            <span>همه تصاویر قدیمی این محصول را برای پروفایل استاندارد جدید صف‌بندی می‌کند.</span>
          </ActionForm>
        )}
        <ul>
          {media.map((m) => (
            <li key={m.id}>
              {m.media.derivatives[0] && (
                <img
                  className="media-preview"
                  data-media-preset={m.presentationPreset}
                  src={new URL(m.media.derivatives[0].url).pathname}
                  width={m.media.derivatives[0].width}
                  height={m.media.derivatives[0].height}
                  alt={m.alt}
                />
              )}
              {m.alt || 'تصویر بدون متن جایگزین'} {m.isPrimary ? '(اصلی)' : ''}
              {can('catalog.product.update') && can('media.manage') && (
                <>
                  <ActionForm
                    label="ذخیره متن جایگزین"
                    action={async (d) => {
                      await api.call('admin.product.media.update', {
                        params: { id, usageId: m.id },
                        version: product.version,
                        body: {
                          alt: text(d, 'alt'),
                          presentationPreset: text(
                            d,
                            'presentationPreset',
                          ) as S['MediaPresentationPreset'],
                        },
                      });
                      await refresh();
                    }}
                  >
                    <Field name="alt" label="متن جایگزین" value={m.alt} />
                    <label>
                      قالب نمایش تصویر
                      <select name="presentationPreset" defaultValue={m.presentationPreset}>
                        <option value="auto">خودکار</option>
                        <option value="tall">بطری بلند</option>
                        <option value="jar">کاسه / جار</option>
                        <option value="tube">تیوب</option>
                        <option value="spray">اسپری</option>
                        <option value="box">جعبه</option>
                        <option value="wide">محصول عریض</option>
                      </select>
                    </label>
                  </ActionForm>
                  <ActionForm
                    label="بازپردازش و نرمال‌سازی تصویر"
                    action={async () => {
                      const asset = await api.call('admin.media.get', {
                        params: { id: m.assetId },
                      });
                      await api.call('admin.media.reprocess', {
                        params: { id: m.assetId },
                        version: asset.version,
                        body: { reason: 'Normalize product media presentation' },
                      });
                      const deadline = Date.now() + 60000;
                      let current = await api.call('admin.media.get', {
                        params: { id: m.assetId },
                      });
                      while (current.state !== 'ready' && Date.now() < deadline) {
                        if (current.state === 'failed') throw new Error('Processing failed');
                        await new Promise((resolve) => setTimeout(resolve, 500));
                        current = await api.call('admin.media.get', { params: { id: m.assetId } });
                      }
                      if (current.state !== 'ready') throw new Error('Processing pending');
                      await refresh();
                    }}
                  >
                    <span>
                      حذف حاشیه‌ی یکنواخت، زمینه سفید و کادر مربعی استاندارد را دوباره تولید می‌کند.
                    </span>
                  </ActionForm>
                  {m.position > 0 && (
                    <ActionForm
                      label="انتقال تصویر به بالا"
                      action={async () => {
                        const ids = media.map((item) => item.id),
                          index = ids.indexOf(m.id);
                        [ids[index - 1], ids[index]] = [ids[index]!, ids[index - 1]!];
                        await api.call('admin.product.media.reorder', {
                          params,
                          version: product.version,
                          body: { orderedUsageIds: ids },
                        });
                        await refresh();
                      }}
                    >
                      <span>ترتیب نمایش تصاویر</span>
                    </ActionForm>
                  )}
                  <ActionForm
                    label="انتخاب تصویر اصلی"
                    action={async () => {
                      await api.call('admin.product.media.primary', {
                        params: { id, usageId: m.id },
                        version: product.version,
                        body: {},
                      });
                      await refresh();
                    }}
                  >
                    <span>{m.position + 1}</span>
                  </ActionForm>
                  <ActionForm
                    label="حذف ارتباط تصویر"
                    action={async () => {
                      await api.call('admin.product.media.detach', {
                        params: { id, usageId: m.id },
                        version: product.version,
                        body: { reason },
                      });
                      await refresh();
                    }}
                  >
                    <span>فایل به‌صورت خودکار حذف نمی‌شود.</span>
                  </ActionForm>
                </>
              )}
            </li>
          ))}
        </ul>
        {can('media.upload') && can('media.manage') && can('catalog.product.update') && (
          <ActionForm
            label="بارگذاری تصویر"
            action={async (d) => {
              const file = d.get('image');
              if (!(file instanceof File) || !file.size) throw new Error('File required');
              if (
                !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
                file.size > 10485760
              )
                throw new CommerceError(400, 'ValidationError', '');
              const upload = await api.call('admin.media.authorize', {
                body: {
                  filename: file.name,
                  contentType: file.type as 'image/png' | 'image/jpeg' | 'image/webp',
                  sizeBytes: file.size,
                },
              });
              const presentationPreset = text(
                d,
                'presentationPreset',
              ) as S['MediaPresentationPreset'];
              setPending({
                id: upload.assetId,
                alt: text(d, 'alt'),
                presentationPreset,
                state: 'upload_pending',
              });
              const receipt = await api.upload(upload.uploadUrl, file);
              await api.call('admin.media.finalize', {
                params: { id: upload.assetId },
                body: { uploadIntentId: upload.uploadIntentId, ...receipt },
              });
              const deadline = Date.now() + 60000;
              let asset: S['MediaAdmin'];
              do {
                asset = await api.call('admin.media.get', { params: { id: upload.assetId } });
                setPending({
                  id: upload.assetId,
                  alt: text(d, 'alt'),
                  presentationPreset,
                  state: asset.state,
                });
                if (asset.state === 'failed') throw new Error('Processing failed');
                if (asset.state === 'ready') break;
                await new Promise((r) => setTimeout(r, 500));
              } while (Date.now() < deadline);
              if (asset.state !== 'ready') throw new Error('Processing pending');
              const current = await api.call('admin.product.get', { params });
              await api.call('admin.product.media.attach', {
                params,
                version: current.version,
                body: { assetId: asset.id, alt: text(d, 'alt'), presentationPreset },
              });
              await refresh();
              setPending(null);
            }}
          >
            <AdminFileInput
              name="image"
              label="فایل تصویر"
              accept="image/png,image/jpeg,image/webp"
              required
            />
            <Field name="alt" label="متن جایگزین تصویر" />
            <label>
              قالب نمایش تصویر
              <select name="presentationPreset" defaultValue="auto">
                <option value="auto">خودکار</option>
                <option value="tall">بطری بلند</option>
                <option value="jar">کاسه / جار</option>
                <option value="tube">تیوب</option>
                <option value="spray">اسپری</option>
                <option value="box">جعبه</option>
                <option value="wide">محصول عریض</option>
              </select>
            </label>
          </ActionForm>
        )}
        {pending && (
          <>
            <p role="status">
              وضعیت تصویر:{' '}
              {(
                {
                  upload_pending: 'در انتظار دریافت فایل',
                  quarantined: 'در صف پردازش',
                  processing: 'در حال پردازش',
                  ready: 'آماده اتصال',
                  failed: 'پردازش ناموفق؛ فایل معتبر دیگری بارگذاری کنید.',
                } as Record<string, string>
              )[pending.state] ?? pending.state}
            </p>
            <ActionForm
              label="بررسی و اتصال تصویر"
              action={async () => {
                const asset = await api.call('admin.media.get', { params: { id: pending.id } });
                setPending({ ...pending, state: asset.state });
                if (asset.state !== 'ready') throw new CommerceError(409, 'MediaNotReady', '');
                const current = await api.call('admin.product.get', { params });
                await api.call('admin.product.media.attach', {
                  params,
                  version: current.version,
                  body: {
                    assetId: asset.id,
                    alt: pending.alt,
                    presentationPreset: pending.presentationPreset,
                  },
                });
                await refresh();
                setPending(null);
              }}
            >
              <span>اگر پردازش زمان بیشتری نیاز داشت، دوباره بررسی کنید.</span>
            </ActionForm>
          </>
        )}
      </details>
      {can('seo.manage') && (
        <details id="seo" className="editor-section product-editor-optional">
          <summary>
            <span>
              <b>نشانی و SEO</b>
              <small>Slug، Metadata، Canonical و Indexability</small>
            </span>
          </summary>
          {!route ? (
            <ActionForm
              label="ثبت نشانی محصول"
              action={async (d) => {
                const ns = (await api.call('admin.seo.namespaces')).items[0]!;
                const currentProduct = await api.call('admin.product.get', { params });
                await api.call('admin.seo.reserve', {
                  body: {
                    ownerType: 'product',
                    ownerId: id,
                    ownerVersion: currentProduct.version,
                    namespaceId: ns.id,
                    path: '/product/' + text(d, 'slug') + '/',
                    reason,
                  },
                });
                await refresh();
              }}
            >
              <Field name="slug" label="نامک محصول" />
            </ActionForm>
          ) : (
            <>
              <p dir="ltr">{route.path}</p>
              <ActionForm
                label="تغییر نامک محصول"
                action={async (d) => {
                  const currentProduct = await api.call('admin.product.get', { params });
                  await api.call('admin.seo.slug', {
                    params: { id: route.id },
                    version: route.version,
                    body: {
                      ownerVersion: currentProduct.version,
                      newPath: '/product/' + text(d, 'slug') + '/',
                      reason: 'Product slug changed from Admin',
                    },
                  });
                  await refresh();
                }}
              >
                <Field
                  name="slug"
                  label="نامک محصول"
                  defaultValue={productSlugFromPath(route.path)}
                />
                <p className="muted">
                  با تغییر نامک، نشانی قبلی به‌صورت خودکار به نشانی جدید redirect می‌شود.
                </p>
              </ActionForm>
              {metadata && (
                <ActionForm
                  label="ذخیره سئو"
                  action={async (d) => {
                    await api.call('admin.seo.metadata.update', {
                      params: { id: route.id },
                      version: metadata.metadataVersion,
                      body: {
                        title: text(d, 'seoTitle') || null,
                        description: text(d, 'seoDescription') || null,
                        indexable: d.get('indexable') === 'on',
                        canonicalMode: 'self',
                        reason,
                      },
                    });
                    await refresh();
                  }}
                >
                  <Field
                    name="seoTitle"
                    label="عنوان سئو"
                    value={metadata.title}
                    required={false}
                  />
                  <Field
                    name="seoDescription"
                    label="توضیحات سئو"
                    value={metadata.description}
                    required={false}
                  />
                  <label>
                    <input type="checkbox" name="indexable" defaultChecked={metadata.indexable} />
                    اجازه نمایه‌سازی
                  </label>
                </ActionForm>
              )}
            </>
          )}
        </details>
      )}
    </>
  );
}
function SkuEditor({
  sku,
  caps,
  refresh,
}: {
  sku: S['SkuAdmin'];
  caps: string[];
  refresh: () => Promise<void>;
}) {
  const [price, setPrice] = useState<S['PriceCurrent']>(),
    [weightHistory, setWeightHistory] = useState<S['SkuShippingWeightHistory']>(),
    [account, setAccount] = useState<S['InventoryBalance']>(),
    [error, setError] = useState('');
  const can = (c: string) => caps.includes(c);
  async function facts() {
    if (can('catalog.product.read'))
      setWeightHistory(await api.call('admin.sku.weight.history', { params: { id: sku.id } }));
    if (can('pricing.read'))
      setPrice(await api.call('admin.price.current', { params: { id: sku.id } }));
    if (can('inventory.read'))
      setAccount((await api.call('admin.inventory.read', { params: { id: sku.id } })).items[0]);
  }
  useEffect(() => {
    void facts().catch(() => setError('دریافت قیمت و موجودی انجام نشد.'));
  }, [sku.id]);
  return (
    <article className="sku-editor-card">
      <header className="sku-editor-card__header">
        <div>
          <span className="muted">SKU</span>
          <h3>
            <bdi dir="ltr">{sku.code}</bdi>
          </h3>
        </div>
        <StatusBadge status={sku.status} />
      </header>
      {error && <p role="alert">{error}</p>}
      <div className="sku-facts">
        <div>
          <span>وزن ارسال هر SKU</span>
          <b>{sku.weightG ? Number(sku.weightG).toLocaleString('fa-IR') + ' گرم' : 'ثبت نشده'}</b>
        </div>
        <div>
          <span>قیمت فعلی</span>
          <b>{can('pricing.read') ? (price?.selling?.minor ?? 'تعیین نشده') : '—'}</b>
          {can('pricing.read') && <small>ریال</small>}
        </div>
        <div>
          <span>موجودی قابل ارائه</span>
          <b>{can('inventory.read') ? (account?.available ?? 'نامشخص') : '—'}</b>
        </div>
        <div>
          <span>رزرو شده</span>
          <b>{can('inventory.read') ? (account?.reserved ?? 'نامشخص') : '—'}</b>
        </div>
      </div>
      {can('catalog.sku.manage') && sku.status !== 'archived' && (
        <ActionForm
          label="ذخیره وزن تأییدشده SKU"
          action={async (d) => {
            await api.call('admin.sku.weight.update', {
              params: { id: sku.id },
              version: sku.version,
              body: {
                weightG: text(d, 'weightG'),
                evidenceSource: text(d, 'evidenceSource'),
                reason: text(d, 'reason'),
              },
            });
            await refresh();
            await facts();
          }}
        >
          <label>
            وزن ناخالص بسته (گرم)
            <input
              name="weightG"
              type="number"
              min="0.001"
              max="30000"
              step="0.001"
              defaultValue={sku.weightG ? String(Number(sku.weightG)) : ''}
              required
            />
          </label>
          <Field
            name="evidenceSource"
            label="منبع معتبر (URL، سند تأمین‌کننده یا اندازه‌گیری انبار)"
          />
          <Field name="reason" label="دلیل ثبت یا اصلاح وزن" />
          <small>
            اندازه هر SKU را جداگانه وارد کنید. وزن محتویات، حجم میلی‌لیتر یا تخمین دسته‌ای وزن
            ارسال نیست.
          </small>
        </ActionForm>
      )}
      {can('catalog.product.read') && weightHistory && weightHistory.items.length > 0 && (
        <details>
          <summary>
            تاریخچه تأیید وزن ({weightHistory.items.length}
            {weightHistory.hasMore ? '+' : ''})
          </summary>
          <ul>
            {weightHistory.items.map((row) => (
              <li key={row.id}>
                <time>{new Date(row.verifiedAt).toLocaleString('fa-IR')}</time>
                {' — '}
                {row.previousWeightG ?? 'ثبت‌نشده'} → {row.verifiedWeightG} گرم {' — '}
                {row.evidenceSource}
              </li>
            ))}
          </ul>
        </details>
      )}
      {can('catalog.sku.manage') && (
        <ActionForm
          label={sku.status === 'enabled' ? 'غیرفعال کردن SKU' : 'فعال کردن SKU'}
          action={async () => {
            await api.call(sku.status === 'enabled' ? 'admin.sku.disable' : 'admin.sku.enable', {
              params: { id: sku.id },
              version: sku.version,
              body: { reason },
            });
            await refresh();
          }}
        >
          <span>وضعیت واحد کالا</span>
        </ActionForm>
      )}
      {can('pricing.read') && price?.timelineId && (
        <History
          key={'price' + price.version}
          title="تاریخچه قیمت"
          load={async (cursor) => {
            const page = await api.call('admin.price.history', {
              params: { id: price.timelineId! },
              query: { limit: 10, ...(cursor ? { cursor } : {}) },
            });
            return {
              next: page.pageInfo.nextCursor,
              items: page.items.map((r) => ({
                id: r.id,
                label: new Date(r.recordedAt).toLocaleString('fa-IR'),
                detail:
                  r.periods.map((p) => p.selling.minor + ' ریال').join('، ') + ' — ' + r.reason,
              })),
            };
          }}
        />
      )}
      {can('pricing.change') && (
        <ActionForm
          label="ثبت قیمت"
          action={async (d) => {
            const policy = await api.call('admin.pricing.policy');
            const current = await api.call('admin.price.current', { params: { id: sku.id } });
            const body: S['PriceTimelineWrite'] = {
              moneyUnitId: policy.moneyUnitId,
              financePolicyVersion: policy.financePolicyVersion,
              periods: [
                {
                  validFrom: new Date(Date.now() - 1000).toISOString(),
                  selling: { amount: latinDigits(text(d, 'amount')), unit: 'toman' },
                },
              ],
              reason: text(d, 'reason'),
            };
            if (current.timelineId)
              await api.call('admin.price.change', {
                params: { id: current.timelineId },
                version: current.version!,
                body,
              });
            else await api.call('admin.price.create', { params: { id: sku.id }, body });
            await facts();
            await refresh();
          }}
        >
          <Field name="amount" label="قیمت پایه به تومان" />
          <Field name="reason" label="دلیل تغییر قیمت" />
        </ActionForm>
      )}
      {can('inventory.read') && account && (
        <History
          key={'stock' + account.version}
          title="تاریخچه موجودی"
          load={async (cursor) => {
            const page = await api.call('admin.inventory.movements', {
              params: { id: account.id },
              query: { limit: 10, ...(cursor ? { cursor } : {}) },
            });
            return {
              next: page.pageInfo.nextCursor,
              items: page.items.map((r) => ({
                id: r.id,
                label: new Date(r.recordedAt).toLocaleString('fa-IR'),
                detail: r.beforeOnHand + ' ← ' + r.afterOnHand + ' — ' + r.reason,
              })),
            };
          }}
        />
      )}
      {can('inventory.adjust') && (
        <ActionForm
          label={account ? 'ثبت اصلاح موجودی' : 'ایجاد حساب موجودی'}
          action={async (d) => {
            if (account)
              await api.call('admin.inventory.adjust', {
                params: { id: account.id },
                version: account.version,
                body: {
                  onHandDelta: stockCountDelta(latinDigits(text(d, 'quantity')), account.onHand),
                  reasonCode: 'manual_count',
                  reason: text(d, 'reason'),
                },
              });
            else {
              const location = (await api.call('admin.inventory.locations')).items[0]!;
              await api.call('admin.inventory.create', {
                body: {
                  skuId: sku.id,
                  stockLocationId: location.id,
                  initialOnHand: latinDigits(text(d, 'quantity')),
                  reason: text(d, 'reason'),
                },
              });
            }
            await facts();
            await refresh();
          }}
        >
          <Field
            name="quantity"
            label={account ? 'موجودی کل جدید (صفر مجاز است)' : 'تعداد اولیه (صفر مجاز است)'}
          />
          <Field name="reason" label="دلیل اصلاح موجودی" />
        </ActionForm>
      )}
    </article>
  );
}
function History({
  title,
  load,
}: {
  title: string;
  load: (
    cursor?: string,
  ) => Promise<{ next: string | null; items: { id: string; label: string; detail: string }[] }>;
}) {
  const [data, setData] = useState<Awaited<ReturnType<typeof load>>>();
  return (
    <details>
      <summary>{title}</summary>
      <ActionForm label="نمایش آخرین سوابق" action={async () => setData(await load())}>
        <span>جدیدترین تغییرات ثبت‌شده</span>
      </ActionForm>
      {data && (
        <>
          <ul>
            {data.items.map((item) => (
              <li key={item.id}>
                <time>{item.label}</time>
                <p>{item.detail}</p>
              </li>
            ))}
          </ul>
          {!data.items.length && <p>سابقه‌ای وجود ندارد.</p>}
          {data.next && (
            <ActionForm label="سوابق قدیمی‌تر" action={async () => setData(await load(data.next!))}>
              <span>صفحه بعد سوابق</span>
            </ActionForm>
          )}
        </>
      )}
    </details>
  );
}
