import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@daromarket/api-client';
import { adminErrorText } from '../errors/admin-errors.js';
import { api } from '../api.js';
import { formText } from '../form.js';
import { PaginationControls, StatusBadge } from '../merchandising/AdminUi.js';
import { SeoHealthDashboard } from './SeoHealthDashboard.js';

type S = components['schemas'];

function errorText(error: unknown): string {
  return adminErrorText(error);
}

export function SeoControlCenter({ capabilities }: { capabilities: string[] }) {
  const canManage = capabilities.includes('seo.manage');
  const [data, setData] = useState<S['SeoControlPage']>();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [appliedKind, setAppliedKind] = useState('all');
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([]);
  const [page, setPage] = useState(1);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [selected, setSelected] = useState<S['SeoControlItem']>();
  const [metadata, setMetadata] = useState<S['MetadataAdmin']>();
  const [message, setMessage] = useState('');

  async function load(
    nextStart: string | undefined = undefined,
    nextPage = 1,
    history: (string | undefined)[] = [],
    filterQuery = appliedQuery,
    filterKind = appliedKind,
  ) {
    const result = await api.call('admin.seo.control', {
      query: {
        limit: 25,
        ...(filterQuery ? { q: filterQuery } : {}),
        kind: filterKind,
        ...(nextStart ? { cursor: nextStart } : {}),
      },
    });
    setData(result);
    setCursor(nextStart);
    setCursorHistory(history);
    setPage(nextPage);
    setNextCursor(result.pageInfo.nextCursor);
    setAppliedQuery(filterQuery);
    setAppliedKind(filterKind);
    return result;
  }

  async function nextPage() {
    if (!nextCursor) return;
    setSelected(undefined);
    setMetadata(undefined);
    await load(nextCursor, page + 1, [...cursorHistory, cursor]);
  }

  async function previousPage() {
    if (!cursorHistory.length) return;
    const history = [...cursorHistory];
    const previousCursor = history.pop();
    setSelected(undefined);
    setMetadata(undefined);
    await load(previousCursor, page - 1, history);
  }

  useEffect(() => {
    void load(undefined, 1, [], '', 'all').catch((error) => setMessage(errorText(error)));
  }, []);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSelected(undefined);
    setMetadata(undefined);
    setMessage('');
    void load(undefined, 1, [], query.trim(), kind).catch((error) => setMessage(errorText(error)));
  }

  const items = data?.items ?? [];

  async function open(item: S['SeoControlItem']) {
    setSelected(item);
    setMetadata(undefined);
    if (item.kind === 'redirect') return;
    try {
      setMetadata(await api.call('admin.seo.metadata.get', { params: { id: item.routeId } }));
    } catch (error) {
      setMessage(errorText(error));
    }
  }

  return (
    <div className="admin-center">
      <div className="page-header">
        <div>
          <h1>SEO Control Center</h1>
          <p>کنترل URL، Indexability، Metadata و Redirectها از یک نمای مرکزی.</p>
        </div>
      </div>
      <SeoHealthDashboard
        onInspectRoute={(path, routeKind) => {
          setQuery(path);
          setKind(routeKind);
          setSelected(undefined);
          setMetadata(undefined);
          setMessage('');
          void load(undefined, 1, [], path, routeKind).catch((error) =>
            setMessage(errorText(error)),
          );
        }}
      />
      {data && (
        <div className="metric-grid">
          <article>
            <b>{data.total}</b>
            <span>URL ثبت‌شده</span>
          </article>
          <article>
            <b>{data.active}</b>
            <span>URL فعال</span>
          </article>
          <article>
            <b>{data.indexable}</b>
            <span>Indexable</span>
          </article>
          <article>
            <b>{data.redirects}</b>
            <span>Redirect</span>
          </article>
          <article>
            <b>{data.missingMetadata}</b>
            <span>بدون Title/Description اختصاصی</span>
          </article>
        </div>
      )}
      <section className="editor-section">
        <form className="inline-actions" onSubmit={applyFilters}>
          <input
            aria-label="جستجوی URL"
            placeholder="جستجو در URL"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="all">همه نوع‌ها</option>
            <option value="product">Product</option>
            <option value="category">Category</option>
            <option value="brand">Brand</option>
            <option value="redirect">Redirect</option>
          </select>
          <button type="submit" className="button">
            اعمال فیلتر
          </button>
        </form>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>URL</th>
                <th>نوع</th>
                <th>وضعیت</th>
                <th>Index</th>
                <th>متادیتای اختصاصی</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.routeId} onClick={() => void open(item)}>
                  <td>
                    <code>{item.path}</code>
                  </td>
                  <td>{item.kind}</td>
                  <td>
                    <StatusBadge status={item.status} />
                  </td>
                  <td>{item.indexable === null ? '—' : item.indexable ? 'Index' : 'Noindex'}</td>
                  <td>
                    {item.kind === 'redirect'
                      ? '—'
                      : !item.metadataVersion
                        ? 'رکورد SEO مفقود (خطای فنی)'
                        : item.metadataComplete
                          ? 'ثبت‌شده'
                          : 'استفاده از جایگزین خودکار'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationControls
          page={page}
          canPrevious={cursorHistory.length > 0}
          canNext={Boolean(nextCursor)}
          onPrevious={() => void previousPage().catch((error) => setMessage(errorText(error)))}
          onNext={() => void nextPage().catch((error) => setMessage(errorText(error)))}
        />
      </section>
      {selected && (
        <section className="editor-section">
          <h2>{selected.path}</h2>
          {selected.kind === 'redirect' ? (
            <p>Redirect → {selected.targetRouteId}</p>
          ) : metadata ? (
            <form
              key={selected.routeId + ':' + (selected.metadataVersion ?? 'none')}
              onSubmit={(event) => {
                event.preventDefault();
                if (!canManage) return;
                const form = new FormData(event.currentTarget);
                const title = formText(form, 'title') || null;
                const description = formText(form, 'description') || null;
                setMessage('');
                void api
                  .call('admin.seo.metadata.update', {
                    params: { id: selected.routeId },
                    version: metadata.metadataVersion,
                    body: {
                      title,
                      description,
                      indexable: form.get('indexable') === 'on',
                      canonicalMode: 'self',
                      reason: 'SEO Control Center update',
                    },
                  })
                  .then(
                    async () => {
                      const next = await api.call('admin.seo.metadata.get', {
                        params: { id: selected.routeId },
                      });
                      setMetadata(next);
                      const refreshed = await load(undefined, 1, [], appliedQuery, appliedKind);
                      setSelected(
                        refreshed.items.find((item) => item.routeId === selected.routeId) ?? {
                          ...selected,
                          title,
                          description,
                          metadataVersion: next.metadataVersion,
                        },
                      );
                      setMessage('Metadata ذخیره شد.');
                    },
                    (error) => setMessage(errorText(error)),
                  );
              }}
            >
              <label>
                عنوان SEO اختصاصی (اختیاری)
                <input
                  name="title"
                  defaultValue={selected.title ?? ''}
                  placeholder={metadata.title}
                  maxLength={300}
                />
              </label>
              <label>
                توضیح SEO اختصاصی (اختیاری)
                <textarea
                  name="description"
                  defaultValue={selected.description ?? ''}
                  placeholder={metadata.description}
                  maxLength={500}
                />
              </label>
              <p className="muted">
                در صورت خالی‌گذاشتن این فیلدها، متن SEO از اطلاعات همان صفحه تولید می‌شود. متن
                جایگزین صرفاً پیش‌نمایش است و با ذخیرهٔ تنظیمات به‌عنوان متن اختصاصی ثبت نمی‌شود.
              </p>
              <label>
                <input name="indexable" type="checkbox" defaultChecked={metadata.indexable} /> قابل
                ایندکس
              </label>
              {canManage && (
                <button type="submit" className="button button--primary">
                  ذخیره SEO
                </button>
              )}
            </form>
          ) : (
            <p>در حال دریافت Metadata…</p>
          )}
        </section>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
