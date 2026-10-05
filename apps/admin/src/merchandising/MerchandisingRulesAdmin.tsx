import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { errorMessage, StatusBadge } from './AdminUi.js';
import { parseMerchandisingRules } from './merchandising-rules-input.js';

type S = components['schemas'];
type ScopeType = S['MerchandisingRuleScopeType'];
type Status = S['MerchandisingRuleStatus'];
type Revision = S['MerchandisingRuleRevisionView'];

function stateLabel(value: Revision['state']): string {
  if (value === 'active') return 'فعال';
  if (value === 'draft') return 'پیش‌نویس';
  return 'بازنشسته';
}

export function MerchandisingRulesAdmin({ capabilities }: { capabilities: string[] }) {
  const canRead = capabilities.includes('merchandising.rules.read');
  const canManage = capabilities.includes('merchandising.rules.manage');
  const canReadCategories = capabilities.includes('catalog.category.read');
  const canReadCollections = capabilities.includes('content.read');

  const [scopeType, setScopeType] = useState<ScopeType>('category');
  const [scopeId, setScopeId] = useState('');
  const [categories, setCategories] = useState<S['CategoryAdmin'][]>([]);
  const [collections, setCollections] = useState<S['ProductCollectionAdmin'][]>([]);
  const [status, setStatus] = useState<Status>();
  const [entriesText, setEntriesText] = useState('');
  const [reason, setReason] = useState('Merchandising override prepared in Admin');
  const [activationReason, setActivationReason] = useState(
    'Merchandising override approved in Admin',
  );
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!canRead) return;
    const tasks: Promise<void>[] = [];
    if (canReadCategories)
      tasks.push(
        api
          .call('admin.category.list', { query: { limit: 100 } })
          .then((value) => setCategories(value.items)),
      );
    if (canReadCollections)
      tasks.push(
        api
          .call('admin.collection.list', { query: { limit: 100 } })
          .then((value) => setCollections(value.items)),
      );
    void Promise.all(tasks).catch((failure) => setError(errorMessage(failure)));
  }, [canRead, canReadCategories, canReadCollections]);

  useEffect(() => {
    setStatus(undefined);
    setError('');
    setNotice('');
  }, [scopeType, scopeId]);

  const scopeOptions = useMemo(
    () =>
      scopeType === 'category'
        ? categories.map((item) => ({ id: item.id, label: item.name }))
        : collections.map((item) => ({
            id: item.id,
            label: item.adminName + (item.displayName ? ` — ${item.displayName}` : ''),
          })),
    [scopeType, categories, collections],
  );

  async function refresh() {
    if (!canRead || !scopeId) return;
    setError('');
    setStatus(
      await api.call('admin.merchandising-rules.status', {
        params: { id: scopeId },
        query: { scopeType },
      }),
    );
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || !scopeId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const entries = parseMerchandisingRules(entriesText);
      const created = await api.call('admin.merchandising-rules.create', {
        body: {
          scopeType,
          scopeId,
          entries,
          reason: reason.trim(),
        },
      });
      setNotice(
        `Revision ${created.version} با ${new Intl.NumberFormat('fa-IR').format(created.entryCount)} override ساخته شد و هنوز فعال نیست.`,
      );
      await refresh();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  async function activate(revision: Revision) {
    if (!canManage) return;
    if (!activationReason.trim()) {
      setError('دلیل فعال‌سازی اجباری است.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const value = await api.call('admin.merchandising-rules.activate', {
        params: { id: revision.id },
        body: { reason: activationReason.trim() },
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
        برای مشاهده Merchandising Rules دسترسی <bdi dir="ltr">merchandising.rules.read</bdi> لازم
        است.
      </p>
    );

  return (
    <div className="admin-center">
      <div className="page-header">
        <div>
          <h1>Merchandising Rules</h1>
          <p>
            Pin و Boost مستقل از فرمول Ranking مدیریت می‌شوند. ترتیب ثابت اعمال Ruleها:
            <bdi dir="ltr"> pin → boost → underlying order</bdi>.
          </p>
        </div>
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

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>Scope</h2>
            <p>
              برای Category فقط sort پیش‌فرض override می‌شود؛ Sort انتخابی کاربر همیشه اولویت دارد.
            </p>
          </div>
        </div>
        <div className="form-grid">
          <label>
            نوع Scope
            <select
              value={scopeType}
              onChange={(event) => {
                setScopeType(event.currentTarget.value as ScopeType);
                setScopeId('');
              }}
            >
              <option value="category">Category</option>
              <option value="product_collection">Product Collection</option>
            </select>
          </label>
          {scopeOptions.length ? (
            <label>
              Scope
              <select value={scopeId} onChange={(event) => setScopeId(event.currentTarget.value)}>
                <option value="">انتخاب کنید</option>
                {scopeOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              Scope ID
              <input
                dir="ltr"
                value={scopeId}
                onChange={(event) => setScopeId(event.currentTarget.value.trim())}
                placeholder="UUID"
              />
            </label>
          )}
        </div>
        <button
          type="button"
          className="button"
          disabled={!scopeId || busy}
          onClick={() => void refresh().catch((failure) => setError(errorMessage(failure)))}
        >
          دریافت وضعیت
        </button>
      </section>

      {status && (
        <>
          <section className="panel-card">
            <div className="panel-card__heading">
              <div>
                <h2>Revision فعال</h2>
                <p>
                  Precedence: <bdi dir="ltr">{status.precedence.join(' > ')}</bdi>
                </p>
              </div>
            </div>
            {status.activeRevision ? (
              <div className="metric-grid">
                <article className="metric-card">
                  <p>Version</p>
                  <strong>{status.activeRevision.version}</strong>
                  <small>{stateLabel(status.activeRevision.state)}</small>
                </article>
                <article className="metric-card">
                  <p>Overrides</p>
                  <strong>
                    {new Intl.NumberFormat('fa-IR').format(status.activeRevision.entryCount)}
                  </strong>
                  <small>بدون تغییر score فرمول Ranking</small>
                </article>
                <article className="metric-card">
                  <p>Activated</p>
                  <strong>
                    {status.activeRevision.activatedAt
                      ? new Date(status.activeRevision.activatedAt).toLocaleString('fa-IR')
                      : '—'}
                  </strong>
                </article>
              </div>
            ) : (
              <p className="empty-state">Rule فعالی برای این Scope وجود ندارد.</p>
            )}
          </section>

          <section className="panel-card">
            <div className="panel-card__heading">
              <div>
                <h2>Preview Overrides</h2>
                <p>این Preview خود overrideها را نشان می‌دهد، نه یک score ترکیبی با Ranking.</p>
              </div>
            </div>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>محصول</th>
                    <th>Action</th>
                    <th>Position</th>
                    <th>Priority</th>
                    <th>Product ID</th>
                  </tr>
                </thead>
                <tbody>
                  {status.preview.map((item) => (
                    <tr key={item.productId}>
                      <td>{item.title}</td>
                      <td>{item.action === 'pin' ? 'Pin' : 'Boost'}</td>
                      <td>{item.position ?? '—'}</td>
                      <td>{item.priority}</td>
                      <td>
                        <code dir="ltr">{item.productId}</code>
                      </td>
                    </tr>
                  ))}
                  {!status.preview.length && (
                    <tr>
                      <td colSpan={5} className="table-empty">
                        Override فعالی وجود ندارد.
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
                  <h2>ساخت Draft Revision</h2>
                  <p>
                    قالب هر سطر: <bdi dir="ltr">productId,pin,position</bdi> یا{' '}
                    <bdi dir="ltr">productId,boost,priority</bdi>.
                  </p>
                </div>
              </div>
              <form className="editor-form" onSubmit={(event) => void create(event)}>
                <label>
                  دلیل ایجاد
                  <textarea
                    required
                    maxLength={1000}
                    rows={3}
                    value={reason}
                    onChange={(event) => setReason(event.currentTarget.value)}
                  />
                </label>
                <label>
                  Rules
                  <textarea
                    dir="ltr"
                    required
                    rows={12}
                    value={entriesText}
                    onChange={(event) => setEntriesText(event.currentTarget.value)}
                    placeholder={
                      '00000000-0000-4000-8000-000000000001,pin,1\n00000000-0000-4000-8000-000000000002,boost,100'
                    }
                  />
                </label>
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
                <p>Activation صریح است و Revision فعال قبلی retired می‌شود.</p>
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
                    <th>Rules</th>
                    <th>Created</th>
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
                      <td>{new Intl.NumberFormat('fa-IR').format(revision.entryCount)}</td>
                      <td>{new Date(revision.createdAt).toLocaleString('fa-IR')}</td>
                      <td>
                        {revision.activatedAt
                          ? new Date(revision.activatedAt).toLocaleString('fa-IR')
                          : '—'}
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
                      <td colSpan={6} className="table-empty">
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
    </div>
  );
}
