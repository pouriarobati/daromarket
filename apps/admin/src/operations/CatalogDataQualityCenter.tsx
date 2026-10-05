import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';

type S = components['schemas'];
type Issue = S['CatalogQualityItem']['issues'][number];
type ScoreCheck = S['CatalogQualityItem']['scoreChecks'][number];

const issueOptions: Array<{ value: 'all' | Issue; label: string }> = [
  { value: 'all', label: 'همه مشکلات' },
  { value: 'missing_brand', label: 'برند ثبت نشده' },
  { value: 'missing_category', label: 'کتگوری ثبت نشده' },
  { value: 'missing_description', label: 'توضیحات محصول ثبت نشده' },
  { value: 'missing_primary_media', label: 'تصویر اصلی ثبت نشده' },
  { value: 'primary_media_not_ready', label: 'تصویر اصلی آماده نیست' },
  { value: 'missing_enabled_sku', label: 'SKU فعال ندارد' },
  { value: 'missing_current_price', label: 'قیمت جاری ندارد' },
  { value: 'missing_inventory_account', label: 'حساب موجودی ندارد' },
  { value: 'missing_seo_route', label: 'Route سئو ندارد' },
  { value: 'legacy_review_identity_conflict', label: 'تداخل هویت Review قدیمی' },
  { value: 'legacy_sales_identity_conflict', label: 'تداخل هویت Sales قدیمی' },
];

const issueLabels = Object.fromEntries(
  issueOptions.filter((item) => item.value !== 'all').map((item) => [item.value, item.label]),
) as Record<Issue, string>;

const scoreCheckLabels: Record<ScoreCheck['key'], string> = {
  brand: 'برند',
  taxonomy: 'کتگوری',
  description: 'توضیحات',
  primary_media: 'تصویر اصلی آماده',
  sellable_sku: 'SKU قابل فروش',
  current_price: 'قیمت جاری',
  inventory: 'حساب موجودی',
  seo_route: 'Route سئو',
};

function errorText(error: unknown): string {
  return error instanceof CommerceError
    ? 'دریافت گزارش انجام نشد. شناسه پیگیری: ' + error.requestId
    : 'دریافت گزارش انجام نشد.';
}

export function CatalogDataQualityCenter() {
  const [page, setPage] = useState<S['CatalogQualityPage']>();
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [issue, setIssue] = useState<'all' | Issue>('all');
  const [maxScore, setMaxScore] = useState<number | undefined>();
  const [cursor, setCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<Array<string | undefined>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load(
    nextCursor: string | undefined,
    nextHistory: Array<string | undefined>,
    q = appliedQuery,
    nextIssue = issue,
    nextMaxScore = maxScore,
  ) {
    setBusy(true);
    setError('');
    try {
      const result = await api.call('admin.catalog.quality', {
        query: {
          limit: 25,
          q,
          issue: nextIssue,
          ...(nextMaxScore === undefined ? {} : { maxScore: nextMaxScore }),
          ...(nextCursor ? { cursor: nextCursor } : {}),
        },
      });
      setPage(result);
      setCursor(nextCursor);
      setHistory(nextHistory);
      setAppliedQuery(q);
      setIssue(nextIssue);
      setMaxScore(nextMaxScore);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void load(undefined, [], '', 'all');
  }, []);

  const summary = page?.summary;
  const cards = summary
    ? [
        ['محصولات بررسی‌شده', summary.totalProducts],
        ['محصولات دارای مشکل', summary.productsWithIssues],
        ['میانگین امتیاز آمادگی', summary.averageQualityScore],
        ['آماده ۱۰۰٪', summary.readyProducts],
        ['بحرانی (<۵۰)', summary.criticalQualityProducts],
        ['نیازمند توجه (۵۰–۷۴)', summary.needsAttentionProducts],
        ['نزدیک به آماده (۷۵–۹۹)', summary.nearlyReadyProducts],
        ['بدون برند', summary.missingBrand],
        ['بدون کتگوری', summary.missingCategory],
        ['بدون توضیحات', summary.missingDescription],
        ['بدون تصویر اصلی', summary.missingPrimaryMedia],
        ['Media آماده نیست', summary.primaryMediaNotReady],
        ['بدون SKU فعال', summary.missingEnabledSku],
        ['بدون قیمت جاری', summary.missingCurrentPrice],
        ['بدون Inventory Account', summary.missingInventoryAccount],
        ['بدون SEO Route', summary.missingSeoRoute],
        ['تداخل Review قدیمی', summary.legacyReviewIdentityConflict],
        ['تداخل Sales قدیمی', summary.legacySalesIdentityConflict],
      ]
    : [];

  return (
    <div className="admin-center">
      <div className="page-header">
        <div>
          <h1>Catalog Data Quality & Migration Control Center</h1>
          <p>
            گزارش فقط‌خواندنی از شکاف‌های کاتالوگ و ناسازگاری‌های Migration؛ هیچ اصلاحی به‌صورت
            خودکار انجام نمی‌شود.
          </p>
        </div>
      </div>

      {error && <p role="alert">{error}</p>}

      {summary && (
        <section className="editor-section" aria-labelledby="quality-summary-title">
          <h2 id="quality-summary-title">خلاصه کیفیت داده</h2>
          <div className="dashboard-grid">
            {cards.map(([label, value]) => (
              <article className="dashboard-card" key={String(label)}>
                <span className="muted">{label}</span>
                <strong>{Number(value).toLocaleString('fa-IR')}</strong>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="editor-section" aria-labelledby="quality-issues-title">
        <h2 id="quality-issues-title">محصولات نیازمند بررسی</h2>
        <form
          className="search-toolbar"
          onSubmit={(event) => {
            event.preventDefault();
            void load(undefined, [], query, issue);
          }}
        >
          <label>
            جستجوی محصول
            <input
              type="search"
              value={query}
              maxLength={300}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="عنوان محصول"
            />
          </label>
          <label>
            نوع مشکل
            <select
              value={issue}
              onChange={(event) => {
                const nextIssue = event.target.value as 'all' | Issue;
                void load(undefined, [], appliedQuery, nextIssue, maxScore);
              }}
            >
              {issueOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            سقف امتیاز آمادگی
            <select
              value={maxScore ?? ''}
              onChange={(event) => {
                const value = event.target.value;
                const nextMaxScore = value === '' ? undefined : Number(value);
                void load(undefined, [], appliedQuery, issue, nextMaxScore);
              }}
            >
              <option value="">همه امتیازها</option>
              <option value="49">کمتر از ۵۰</option>
              <option value="74">تا ۷۴</option>
              <option value="99">کمتر از ۱۰۰</option>
            </select>
          </label>
          <button type="submit" disabled={busy}>
            اعمال فیلتر
          </button>
        </form>

        {busy && !page ? <p role="status">در حال دریافت گزارش…</p> : null}
        {page && page.items.length === 0 ? (
          <p className="empty-state">برای فیلتر فعلی موردی پیدا نشد.</p>
        ) : null}
        {page && page.items.length > 0 ? (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>محصول</th>
                  <th>وضعیت</th>
                  <th>امتیاز آمادگی</th>
                  <th>چک‌های امتیاز</th>
                  <th>مشکلات</th>
                  <th>آخرین تغییر</th>
                  <th>اقدام</th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((item) => (
                  <tr key={item.productId}>
                    <td>{item.title}</td>
                    <td>{item.active ? 'فعال' : 'غیرفعال'}</td>
                    <td>
                      <strong>{item.qualityScore.toLocaleString('fa-IR')}٪</strong>
                      <small className="muted"> {item.scoreVersion}</small>
                    </td>
                    <td>
                      <ul className="compact-list">
                        {item.scoreChecks.map((check) => (
                          <li key={check.key}>
                            {check.passed ? '✓' : '✕'} {scoreCheckLabels[check.key]}
                          </li>
                        ))}
                      </ul>
                    </td>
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
                      <Link className="button button--secondary" to={'/products/' + item.productId}>
                        باز کردن محصول
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {page && (
          <div className="inline-actions" aria-label="صفحه‌بندی گزارش">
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
              disabled={busy || !page.pageInfo.hasNextPage || !page.pageInfo.nextCursor}
              onClick={() => {
                if (!page.pageInfo.nextCursor) return;
                void load(page.pageInfo.nextCursor, [...history, cursor]);
              }}
            >
              صفحه بعد
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
