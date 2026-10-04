import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { JalaliDateTimeField } from '../date/JalaliDateTimeField.js';
import { formatPersianDateTime } from '../date/persian.js';
import { errorMessage, fieldText, StatusBadge } from '../merchandising/AdminUi.js';
import { parseScores } from './ranking-input.js';

type S = components['schemas'];
type Status = S['CategoryRankingStatus'];
type Revision = S['CategoryRankingRevisionView'];

function stateLabel(value: Revision['state']): string {
  if (value === 'active') return 'فعال';
  if (value === 'draft') return 'پیش‌نویس';
  return 'بازنشسته';
}

export function CategoryRankingAdmin({
  categoryId,
  capabilities,
}: {
  categoryId: string;
  capabilities: string[];
}) {
  const canRead = capabilities.includes('catalog.ranking.read');
  const canManage = capabilities.includes('catalog.ranking.manage');
  const [status, setStatus] = useState<Status>();
  const [scoresText, setScoresText] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [activationReason, setActivationReason] = useState(
    'Ranking snapshot approved in Admin',
  );

  async function refresh() {
    if (!canRead) return;
    setError('');
    setStatus(await api.call('admin.category-ranking.status', { params: { id: categoryId } }));
  }

  useEffect(() => {
    void refresh().catch((reason) => setError(errorMessage(reason)));
  }, [categoryId, canRead]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = new FormData(event.currentTarget);
      const formulaVersion = fieldText(data, 'formulaVersion');
      const sourceSnapshotAt = fieldText(data, 'sourceSnapshotAt');
      const reason = fieldText(data, 'reason');
      if (!formulaVersion || !sourceSnapshotAt || !reason)
        throw new Error('Formula Version، زمان snapshot و دلیل ایجاد اجباری است.');
      const scores = parseScores(scoresText);
      const created = await api.call('admin.category-ranking.create', {
        params: { id: categoryId },
        body: { formulaVersion, sourceSnapshotAt, scores, reason },
      });
      setNotice(
        `Revision ${created.version} با ${new Intl.NumberFormat('fa-IR').format(created.scoreCount)} score ساخته شد و هنوز فعال نیست.`,
      );
      setScoresText('');
      await refresh();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  async function activate(revision: Revision) {
    if (!canManage) return;
    const reason = activationReason.trim();
    if (!reason) {
      setError('دلیل فعال‌سازی اجباری است.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const value = await api.call('admin.category-ranking.activate', {
        params: { id: revision.id },
        body: { reason },
      });
      setNotice(`Revision ${value.version} فعال شد.`);
      await refresh();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  if (!canRead)
    return (
      <p className="empty-state">
        برای مشاهده Category Ranking دسترسی <bdi dir="ltr">catalog.ranking.read</bdi> لازم است.
      </p>
    );

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">
            <Link to="/catalog/categories">کتگوری‌ها</Link> /{' '}
            <Link to={'/catalog/categories/' + categoryId}>ویرایش کتگوری</Link> / Ranking
          </p>
          <h1>Category Ranking</h1>
          <p>
            این بخش فقط خروجی فرمول را به‌صورت snapshot نسخه‌دار ذخیره می‌کند؛ وزن یا فرمولی در
            Admin ساخته نمی‌شود.
          </p>
        </div>
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => void refresh().catch((reason) => setError(errorMessage(reason)))}
        >
          تازه‌سازی
        </button>
      </div>

      {error && (
        <p className="alert alert--danger" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="alert alert--success" role="status">
          {notice}
        </p>
      )}

      {!status ? (
        <p role="status">در حال دریافت وضعیت Ranking…</p>
      ) : (
        <>
          <section className="panel-card">
            <div className="panel-card__heading">
              <div>
                <h2>Revision فعال</h2>
                <p>Storefront فقط در sort پیش‌فرض از revision فعال استفاده می‌کند.</p>
              </div>
            </div>
            {status.activeRevision ? (
              <div className="metric-grid">
                <article className="metric-card">
                  <p>Version</p>
                  <strong>{status.activeRevision.version}</strong>
                  <small dir="ltr">{status.activeRevision.formulaVersion}</small>
                </article>
                <article className="metric-card">
                  <p>تعداد score</p>
                  <strong>
                    {new Intl.NumberFormat('fa-IR').format(status.activeRevision.scoreCount)}
                  </strong>
                  <small>محصول بدون score از fallback قطعی استفاده می‌کند</small>
                </article>
                <article className="metric-card">
                  <p>زمان منبع</p>
                  <strong>{formatPersianDateTime(status.activeRevision.sourceSnapshotAt)}</strong>
                  <small>Snapshot ورودی فرمول</small>
                </article>
              </div>
            ) : (
              <p className="empty-state">
                Revision فعالی وجود ندارد؛ ترتیب پیش‌فرض فعلی بدون تغییر استفاده می‌شود.
              </p>
            )}
          </section>

          <section className="panel-card">
            <div className="panel-card__heading">
              <div>
                <h2>Preview ترتیب فعال</h2>
                <p>حداکثر ۱۰۰ محصول اول برای کنترل قبل و بعد از activation.</p>
              </div>
            </div>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>محصول</th>
                    <th>Score</th>
                    <th>Product ID</th>
                  </tr>
                </thead>
                <tbody>
                  {status.preview.map((item) => (
                    <tr key={item.productId}>
                      <td>{new Intl.NumberFormat('fa-IR').format(item.rank)}</td>
                      <td>{item.title}</td>
                      <td dir="ltr">{item.score}</td>
                      <td>
                        <code dir="ltr">{item.productId}</code>
                      </td>
                    </tr>
                  ))}
                  {!status.preview.length && (
                    <tr>
                      <td colSpan={4} className="table-empty">
                        Preview فعالی وجود ندارد.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {canManage && (
            <section className="panel-card">
              <div className="panel-card__heading">
                <div>
                  <h2>ساخت Ranking Snapshot</h2>
                  <p>
                    CSV یا متن دو ستونه با قالب <bdi dir="ltr">productId,score</bdi>. Score باید
                    خروجی فرمول مصوب باشد.
                  </p>
                </div>
              </div>
              <form className="editor-form" onSubmit={(event) => void create(event)}>
                <div className="form-grid">
                  <label>
                    Formula Version
                    <input
                      name="formulaVersion"
                      dir="ltr"
                      required
                      maxLength={100}
                      placeholder="category-ranking-v1"
                    />
                  </label>
                  <JalaliDateTimeField name="sourceSnapshotAt" label="زمان Snapshot منبع" />
                  <label className="feature-flag-wide">
                    دلیل ایجاد
                    <textarea
                      name="reason"
                      required
                      maxLength={1000}
                      defaultValue="Category ranking score snapshot imported"
                      rows={3}
                    />
                  </label>
                  <label className="feature-flag-wide">
                    فایل CSV (اختیاری)
                    <input
                      type="file"
                      accept=".csv,text/csv,text/plain"
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        if (!file) return;
                        void file
                          .text()
                          .then(setScoresText)
                          .catch(() => setError('خواندن فایل CSV انجام نشد.'));
                      }}
                    />
                  </label>
                  <label className="feature-flag-wide">
                    Product Scores
                    <textarea
                      dir="ltr"
                      required
                      value={scoresText}
                      onChange={(event) => setScoresText(event.currentTarget.value)}
                      rows={12}
                      placeholder={'productId,score\n00000000-0000-4000-8000-000000000001,12.5'}
                    />
                  </label>
                </div>
                <button className="button button--primary" type="submit" disabled={busy}>
                  {busy ? 'در حال ثبت…' : 'ساخت Draft Revision'}
                </button>
              </form>
            </section>
          )}

          <section className="panel-card">
            <div className="panel-card__heading">
              <div>
                <h2>Revision History</h2>
                <p>Activation صریح است و revision فعال قبلی به حالت retired می‌رود.</p>
              </div>
            </div>
            {canManage && (
              <label>
                دلیل فعال‌سازی
                <input
                  value={activationReason}
                  maxLength={1000}
                  onChange={(event) => setActivationReason(event.currentTarget.value)}
                />
              </label>
            )}
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Version</th>
                    <th>State</th>
                    <th>Formula</th>
                    <th>Scores</th>
                    <th>Source Snapshot</th>
                    <th>Activated</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {status.revisions.map((revision) => (
                    <tr key={revision.id}>
                      <td>{revision.version}</td>
                      <td>
                        <StatusBadge
                          status={
                            revision.state === 'active'
                              ? 'active'
                              : revision.state === 'draft'
                                ? 'draft'
                                : 'archived'
                          }
                        />
                        <small>{stateLabel(revision.state)}</small>
                      </td>
                      <td dir="ltr">{revision.formulaVersion}</td>
                      <td>{new Intl.NumberFormat('fa-IR').format(revision.scoreCount)}</td>
                      <td>{formatPersianDateTime(revision.sourceSnapshotAt)}</td>
                      <td>
                        {revision.activatedAt ? formatPersianDateTime(revision.activatedAt) : '—'}
                      </td>
                      <td>
                        {canManage && revision.state === 'draft' && (
                          <button
                            type="button"
                            className="button button--primary"
                            disabled={busy}
                            onClick={() => void activate(revision)}
                          >
                            فعال‌سازی
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!status.revisions.length && (
                    <tr>
                      <td colSpan={7} className="table-empty">
                        Revisionی ساخته نشده است.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
