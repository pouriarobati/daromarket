import { useEffect, useMemo, useState } from 'react';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';
import { formText } from '../form.js';
import { StatusBadge } from '../merchandising/AdminUi.js';

type S = components['schemas'];

function errorText(error: unknown) {
  return error instanceof CommerceError
    ? 'عملیات انجام نشد. شناسه پیگیری: ' + error.requestId
    : 'عملیات انجام نشد.';
}

export function SeoControlCenter({ capabilities }: { capabilities: string[] }) {
  const canManage = capabilities.includes('seo.manage');
  const [data, setData] = useState<S['SeoControlPage']>();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all');
  const [selected, setSelected] = useState<S['SeoControlItem']>();
  const [metadata, setMetadata] = useState<S['MetadataAdmin']>();
  const [message, setMessage] = useState('');

  async function refresh() {
    setData(await api.call('admin.seo.control'));
  }

  useEffect(() => {
    void refresh().catch((error) => setMessage(errorText(error)));
  }, []);

  const items = useMemo(
    () =>
      (data?.items ?? []).filter(
        (item) =>
          (kind === 'all' || item.kind === kind) &&
          (!query || item.path.toLocaleLowerCase('fa').includes(query.toLocaleLowerCase('fa'))),
      ),
    [data, query, kind],
  );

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
            <span>Metadata ناقص</span>
          </article>
        </div>
      )}
      <section className="editor-section">
        <div className="inline-actions">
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
        </div>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>URL</th>
                <th>نوع</th>
                <th>وضعیت</th>
                <th>Index</th>
                <th>Metadata</th>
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
                  <td>{item.metadataComplete ? 'کامل' : 'ناقص'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {selected && (
        <section className="editor-section">
          <h2>{selected.path}</h2>
          {selected.kind === 'redirect' ? (
            <p>Redirect → {selected.targetRouteId}</p>
          ) : metadata ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!canManage) return;
                const form = new FormData(event.currentTarget);
                setMessage('');
                void api
                  .call('admin.seo.metadata.update', {
                    params: { id: selected.routeId },
                    version: metadata.metadataVersion,
                    body: {
                      title: formText(form, 'title') || null,
                      description: formText(form, 'description') || null,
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
                      await refresh();
                      setMessage('Metadata ذخیره شد.');
                    },
                    (error) => setMessage(errorText(error)),
                  );
              }}
            >
              <label>
                Title
                <input name="title" defaultValue={metadata.title ?? ''} maxLength={300} />
              </label>
              <label>
                Description
                <textarea
                  name="description"
                  defaultValue={metadata.description ?? ''}
                  maxLength={500}
                />
              </label>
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
