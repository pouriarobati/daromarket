import { useEffect, useState, type FormEvent } from 'react';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';
import { JalaliDateTimeField } from '../date/JalaliDateTimeField.js';

type S = components['schemas'];

function errorText(error: unknown): string {
  return error instanceof CommerceError
    ? 'دریافت Audit Log انجام نشد. شناسه پیگیری: ' + error.requestId
    : 'دریافت Audit Log انجام نشد.';
}

export function AuditLogCenter() {
  const [items, setItems] = useState<S['AuditView'][]>([]);
  const [selected, setSelected] = useState<S['AuditView']>();
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    from: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    to: new Date().toISOString(),
    purpose: 'Operational audit review',
    resourceType: '',
    resourceId: '',
    actorId: '',
    actionCode: '',
    requestId: '',
  });
  const [message, setMessage] = useState('');

  async function search(cursor?: string) {
    setMessage('');
    try {
      const result = await api.call('admin.audit.search', {
        query: {
          from: filters.from,
          to: filters.to,
          purpose: filters.purpose,
          limit: 100,
          ...(filters.resourceType ? { resourceType: filters.resourceType } : {}),
          ...(filters.resourceId ? { resourceId: filters.resourceId } : {}),
          ...(filters.actorId ? { actorId: filters.actorId } : {}),
          ...(filters.actionCode ? { actionCode: filters.actionCode } : {}),
          ...(filters.requestId ? { requestId: filters.requestId } : {}),
          ...(cursor ? { cursor } : {}),
        },
      });
      setItems(result.items);
      setNextCursor(result.pageInfo.nextCursor);
    } catch (error) {
      setMessage(errorText(error));
    }
  }

  useEffect(() => {
    void search();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = {
      from: String(form.get('from') ?? ''),
      to: String(form.get('to') ?? ''),
      purpose: String(form.get('purpose') ?? '').trim(),
      resourceType: String(form.get('resourceType') ?? '').trim(),
      resourceId: String(form.get('resourceId') ?? '').trim(),
      actorId: String(form.get('actorId') ?? '').trim(),
      actionCode: String(form.get('actionCode') ?? '').trim(),
      requestId: String(form.get('requestId') ?? '').trim(),
    };
    setFilters(next);
    setSelected(undefined);
    setMessage('');
    void api
      .call('admin.audit.search', {
        query: {
          from: next.from,
          to: next.to,
          purpose: next.purpose,
          limit: 100,
          ...(next.resourceType ? { resourceType: next.resourceType } : {}),
          ...(next.resourceId ? { resourceId: next.resourceId } : {}),
          ...(next.actorId ? { actorId: next.actorId } : {}),
          ...(next.actionCode ? { actionCode: next.actionCode } : {}),
          ...(next.requestId ? { requestId: next.requestId } : {}),
        },
      })
      .then(
        (result) => {
          setItems(result.items);
          setNextCursor(result.pageInfo.nextCursor);
        },
        (error) => setMessage(errorText(error)),
      );
  }

  return (
    <div className="admin-center">
      <div className="page-header">
        <div>
          <h1>Admin Audit Log</h1>
          <p>ردیابی immutable عملیات کارکنان با Purpose اجباری برای هر مشاهده.</p>
        </div>
      </div>

      <section className="editor-section">
        <form onSubmit={submit}>
          <div className="form-grid">
            <JalaliDateTimeField name="from" label="از" defaultValue={filters.from} />
            <JalaliDateTimeField name="to" label="تا" defaultValue={filters.to} />
            <label>
              هدف مشاهده
              <input name="purpose" defaultValue={filters.purpose} required maxLength={300} />
            </label>
            <label>
              Resource Type
              <input name="resourceType" defaultValue={filters.resourceType} maxLength={64} />
            </label>
            <label>
              Action Code
              <input name="actionCode" defaultValue={filters.actionCode} maxLength={64} />
            </label>
            <label>
              Resource ID
              <input name="resourceId" defaultValue={filters.resourceId} />
            </label>
            <label>
              Actor ID
              <input name="actorId" defaultValue={filters.actorId} />
            </label>
            <label>
              Request ID
              <input name="requestId" defaultValue={filters.requestId} />
            </label>
          </div>
          <button type="submit" className="button button--primary">
            جستجو
          </button>
        </form>
      </section>

      <section className="editor-section">
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>زمان</th>
                <th>Action</th>
                <th>Resource</th>
                <th>Actor</th>
                <th>Reason</th>
                <th>Request</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item.id}
                  onClick={() => {
                    setMessage('');
                    void api
                      .call('admin.audit.get', {
                        params: { id: item.id },
                        query: { purpose: filters.purpose },
                      })
                      .then(setSelected, (error) => setMessage(errorText(error)));
                  }}
                >
                  <td>{new Date(item.recordedAt).toLocaleString('fa-IR')}</td>
                  <td>
                    <code>{item.actionCode}</code>
                  </td>
                  <td>
                    {item.resourceType}
                    <small>{item.resourceId}</small>
                  </td>
                  <td>{item.actorId ?? item.serviceCode ?? 'system'}</td>
                  <td>{item.reason ?? '—'}</td>
                  <td>
                    <code>{item.requestId.slice(0, 8)}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {nextCursor && (
          <button type="button" onClick={() => void search(nextCursor)}>
            صفحه بعد
          </button>
        )}
      </section>

      {selected && (
        <section className="editor-section">
          <h2>جزئیات Audit</h2>
          <dl className="detail-grid">
            <div>
              <dt>Action</dt>
              <dd>{selected.actionCode}</dd>
            </div>
            <div>
              <dt>Resource</dt>
              <dd>
                {selected.resourceType} / {selected.resourceId}
              </dd>
            </div>
            <div>
              <dt>Changed Fields</dt>
              <dd>{selected.changedFields.join('، ') || '—'}</dd>
            </div>
            <div>
              <dt>Reason</dt>
              <dd>{selected.reason ?? '—'}</dd>
            </div>
            <div>
              <dt>Operation ID</dt>
              <dd>
                <code>{selected.operationId}</code>
              </dd>
            </div>
            <div>
              <dt>Request ID</dt>
              <dd>
                <code>{selected.requestId}</code>
              </dd>
            </div>
          </dl>
        </section>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
