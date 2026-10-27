import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { components } from '@daromarket/api-client';
import { adminErrorText } from '../errors/admin-errors.js';
import { api } from '../api.js';

type S = components['schemas'];
type HealthItem = S['SeoHealthItem'];
type Issue = S['SeoHealthIssue'];
type RouteKind = HealthItem['kind'];

const issueOptions: Array<{ value: 'all' | Issue; label: string }> = [
  { value: 'all', label: 'خطاهای فنی (پیش‌فرض)' },
  { value: 'missing_metadata', label: 'SEO Metadata وجود ندارد' },
  { value: 'missing_title', label: 'عنوان SEO اختصاصی ثبت نشده (Fallback)' },
  { value: 'missing_description', label: 'توضیح SEO اختصاصی ثبت نشده (Fallback)' },
  { value: 'indexability_visibility_mismatch', label: 'Indexability با وضعیت Owner ناسازگار است' },
  { value: 'orphan_owner_route', label: 'Route فعال بدون Owner فعال' },
  { value: 'redirect_chain', label: 'Redirect chain' },
  { value: 'redirect_target_inactive', label: 'Redirect به Route غیرفعال' },
  { value: 'sitemap_excluded_indexable', label: 'Indexable ولی خارج از Sitemap' },
  { value: 'migration_path_mismatch', label: 'ناسازگاری Path با نوع Route' },
];

const issueLabels = Object.fromEntries(
  issueOptions
    .filter((option) => option.value !== 'all')
    .map((option) => [option.value, option.label]),
) as Record<Issue, string>;

function errorText(error: unknown): string {
  return adminErrorText(error);
}

function ownerPath(item: HealthItem): string | null {
  if (!item.ownerId) return null;
  if (item.kind === 'product') return '/products/' + item.ownerId;
  if (item.kind === 'category') return '/catalog/categories/' + item.ownerId;
  if (item.kind === 'brand') return '/catalog/brands/' + item.ownerId;
  return null;
}

export function SeoHealthDashboard({
  onInspectRoute,
}: {
  onInspectRoute: (path: string, kind: RouteKind) => void;
}) {
  const [data, setData] = useState<S['SeoHealthPage']>();
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [kind, setKind] = useState<'all' | RouteKind>('all');
  const [issue, setIssue] = useState<'all' | Issue>('all');
  const [cursor, setCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<Array<string | undefined>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load(
    nextCursor: string | undefined,
    nextHistory: Array<string | undefined>,
    q = appliedQuery,
    nextKind = kind,
    nextIssue = issue,
  ) {
    setBusy(true);
    setError('');
    try {
      const result = await api.call('admin.seo.health', {
        query: {
          limit: 25,
          q,
          kind: nextKind,
          issue: nextIssue,
          ...(nextCursor ? { cursor: nextCursor } : {}),
        },
      });
      setData(result);
      setCursor(nextCursor);
      setHistory(nextHistory);
      setAppliedQuery(q);
      setKind(nextKind);
      setIssue(nextIssue);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void load(undefined, [], '', 'all', 'all');
  }, []);
  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void load(undefined, [], query.trim(), kind, issue);
  }

  const summary = data?.summary;
  const technicalCards = summary
    ? [
        ['رکورد SEO مفقود', summary.missingMetadata],
        ['Indexability mismatch', summary.indexabilityMismatches],
        ['Owner route ناسالم', summary.orphanOwnerRoutes],
        ['Redirect chain', summary.redirectChains],
        ['Redirect target ناسالم', summary.redirectTargetInactive],
        ['Sitemap inconsistency', summary.sitemapInconsistencies],
        ['Migration exception', summary.migrationExceptions],
      ]
    : [];
  const contentCards = summary
    ? [
        ['عنوان SEO اختصاصی ندارد', summary.missingTitle],
        ['توضیح SEO اختصاصی ندارد', summary.missingDescription],
      ]
    : [];
  const technicalFindings = technicalCards.reduce((sum, [, value]) => sum + Number(value), 0);
  const contentWarnings = contentCards.reduce((sum, [, value]) => sum + Number(value), 0);
  const overviewCards = summary
    ? [
        ['Routeهای بررسی‌شده', summary.totalRoutes],
        ['Routeهای دارای خطای فنی', summary.routesWithIssues],
        ['رخدادهای فنی', technicalFindings],
        ['هشدارهای بهبود محتوا', contentWarnings],
      ]
    : [];

  return (
    <section className="editor-section" aria-labelledby="seo-health-title">
      <div className="section-heading">
        <div>
          <h2 id="seo-health-title">SEO Health Dashboard</h2>
          <p className="muted">
            تشخیص فقط‌خواندنی روی Route، Metadata، Indexability، Redirect و Sitemap؛ بدون metric
            ساختگی از Ranking یا Traffic. خالی بودن عنوان یا توضیح SEO اختصاصی لزوماً به معنی خالی
            بودن تگ‌های صفحه نیست: Storefront از نام و توضیح محصول به‌عنوان جایگزین استفاده می‌کند.
            این موارد نیازمند بررسی کیفیت محتوا هستند، نه لزوماً خطای فنیِ نبود متاتگ.
          </p>
        </div>
      </div>

      {error && <p role="alert">{error}</p>}

      {summary && (
        <>
          <div className="dashboard-grid">
            {overviewCards.map(([label, value]) => (
              <article className="dashboard-card" key={String(label)}>
                <span className="muted">{label}</span>
                <strong>{Number(value).toLocaleString('fa-IR')}</strong>
              </article>
            ))}
          </div>
          <h3>وضعیت فنی SEO</h3>
          <p className="muted">
            این موارد به مسیر، انتشار، Indexability، Redirect یا Sitemap مربوط هستند. تعداد رخدادها
            ممکن است از تعداد URLهای درگیر بیشتر باشد.
          </p>
          <div className="dashboard-grid">
            {technicalCards.map(([label, value]) => (
              <article className="dashboard-card" key={String(label)}>
                <span className="muted">{label}</span>
                <strong>{Number(value).toLocaleString('fa-IR')}</strong>
              </article>
            ))}
          </div>
          <h3>فرصت‌های بهبود محتوای SEO</h3>
          <p className="muted">
            این شمارنده‌ها فقط نبود عنوان یا توضیح اختصاصی را نشان می‌دهند و در فیلتر پیش‌فرض خطاهای
            فنی حساب نمی‌شوند؛ Storefront متن جایگزین تولید می‌کند. برای سنجش کیفیت و یکتابودن
            متن‌ها، فیلترهای «عنوان/توضیح SEO اختصاصی ثبت نشده» را جداگانه انتخاب کنید.
          </p>
          <div className="dashboard-grid">
            {contentCards.map(([label, value]) => (
              <article className="dashboard-card" key={String(label)}>
                <span className="muted">{label}</span>
                <strong>{Number(value).toLocaleString('fa-IR')}</strong>
              </article>
            ))}
          </div>
        </>
      )}

      <form className="search-toolbar" onSubmit={applyFilters}>
        <label>
          جستجوی URL
          <input
            type="search"
            value={query}
            maxLength={500}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="/product/..."
          />
        </label>
        <label>
          نوع Route
          <select
            value={kind}
            onChange={(event) => {
              const nextKind = event.target.value as 'all' | RouteKind;
              void load(undefined, [], appliedQuery, nextKind, issue);
            }}
          >
            <option value="all">همه نوع‌ها</option>
            <option value="product">Product</option>
            <option value="category">Category</option>
            <option value="brand">Brand</option>
            <option value="redirect">Redirect</option>
          </select>
        </label>
        <label>
          نوع مشکل
          <select
            value={issue}
            onChange={(event) => {
              const nextIssue = event.target.value as 'all' | Issue;
              void load(undefined, [], appliedQuery, kind, nextIssue);
            }}
          >
            {issueOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={busy}>
          اعمال فیلتر
        </button>
      </form>
      {busy && !data ? <p role="status">در حال بررسی SEO…</p> : null}
      {data && data.items.length === 0 ? (
        <p className="empty-state">
          برای فیلتر فعلی موردی پیدا نشد؛ نبود متادیتای اختصاصی از خطاهای فنی جداست.
        </p>
      ) : null}
      {data && data.items.length > 0 ? (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>URL</th>
                <th>نوع</th>
                <th>وضعیت</th>
                <th>Index</th>
                <th>مشکلات</th>
                <th>آخرین تغییر</th>
                <th>اقدام</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((item) => {
                const editPath = ownerPath(item);
                return (
                  <tr key={item.routeId}>
                    <td>
                      <code>{item.path}</code>
                    </td>
                    <td>{item.kind}</td>
                    <td>
                      {item.status}
                      {item.ownerActive === false ? ' / Owner inactive' : ''}
                    </td>
                    <td>{item.indexable === null ? '—' : item.indexable ? 'Index' : 'Noindex'}</td>
                    <td>
                      <ul className="compact-list">
                        {item.issues.map((value) => (
                          <li key={value}>{issueLabels[value]}</li>
                        ))}
                      </ul>
                    </td>
                    <td>
                      {new Intl.DateTimeFormat('fa-IR', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(item.updatedAt))}
                    </td>
                    <td>
                      <div className="inline-actions">
                        {editPath && (
                          <Link className="button button--secondary" to={editPath}>
                            Owner
                          </Link>
                        )}
                        <button
                          type="button"
                          className="button button--secondary"
                          onClick={() => onInspectRoute(item.path, item.kind)}
                        >
                          بررسی Route
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {data && (
        <div className="inline-actions" aria-label="صفحه‌بندی SEO Health">
          <button
            type="button"
            disabled={busy || history.length === 0}
            onClick={() => {
              const previous = [...history];
              const previousCursor = previous.pop();
              void load(previousCursor, previous);
            }}
          >
            صفحه قبل
          </button>
          <button
            type="button"
            disabled={busy || !data.pageInfo.hasNextPage || !data.pageInfo.nextCursor}
            onClick={() => {
              if (!data.pageInfo.nextCursor) return;
              void load(data.pageInfo.nextCursor, [...history, cursor]);
            }}
          >
            صفحه بعد
          </button>
        </div>
      )}
    </section>
  );
}
