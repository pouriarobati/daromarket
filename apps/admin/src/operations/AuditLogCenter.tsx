import { useEffect, useState, type FormEvent } from 'react';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';
import { formText } from '../form.js';
import { JalaliDateTimeField } from '../date/JalaliDateTimeField.js';
import { PaginationControls } from '../merchandising/AdminUi.js';

type S = components['schemas'];

function errorText(error: unknown): string {
  return error instanceof CommerceError
    ? 'دریافت Audit Log انجام نشد. شناسه پیگیری: ' + error.requestId
    : 'دریافت Audit Log انجام نشد.';
}

export function AuditLogCenter() {
  const [items, setItems] = useState<S['AuditView'][]>([]);
  const [selected, setSelected] = useState<S['AuditView']>();
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([]);
  const [page, setPage] = useState(1);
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

  async function search(
    nextStart: string | undefined = undefined,
    nextPage = 1,
    history: (string | undefined)[] = [],
    activeFilters = filters,
  ) {
    setMessage('');
    try {
      const result = await api.call('admin.audit.search', {
        query: {
          from: activeFilters.from,
          to: activeFilters.to,
          purpose: activeFilters.purpose,
          limit: 25,
          ...(activeFilters.resourceType ? { resourceType: activeFilters.resourceType } : {}),
          ...(activeFilters.resourceId ? { resourceId: activeFilters.resourceId } : {}),
          ...(activeFilters.actorId ? { actorId: activeFilters.actorId } : {}),
          ...(activeFilters.actionCode ? { actionCode: activeFilters.actionCode } : {}),
          ...(activeFilters.requestId ? { requestId: activeFilters.requestId } : {}),
          ...(nextStart ? { cursor: nextStart } : {}),
        },
      });
      setItems(result.items);
      setCursor(nextStart);
      setCursorHistory(history);
      setPage(nextPage);
      setNextCursor(result.pageInfo.nextCursor);
    } catch (error) {
      setMessage(errorText(error));
    }
  }

  async function nextPage() {
    if (!nextCursor) return;
    await search(nextCursor, page + 1, [...cursorHistory, cursor]);
  }

  async function previousPage() {
    if (!cursorHistory.length) return;
    const history = [...cursorHistory];
    const previousCursor = history.pop();
    await search(previousCursor, page - 1, history);
  }

  useEffect(() => {
    void search();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = {
      from: formText(form, 'from'),
      to: formText(form, 'to'),
      purpose: formText(form, 'purpose'),
      resourceType: formText(form, 'resourceType'),
      resourceId: formText(form, 'resourceId'),
      actorId: formText(form, 'actorId'),
      actionCode: formText(form, 'actionCode'),
      requestId: formText(form, 'requestId'),
    };
    setFilters(next);
    setSelected(undefined);
    setMessage('');
    void search(undefined, 1, [], next);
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
        <PaginationControls
          page={page}
          canPrevious={cursorHistory.length > 0}
          canNext={Boolean(nextCursor)}
          onPrevious={() => void previousPage()}
          onNext={() => void nextPage()}
        />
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
