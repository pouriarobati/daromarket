import { useEffect, useState } from 'react';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';
import { PaginationControls } from '../merchandising/AdminUi.js';

type S = components['schemas'];

export function InventoryLedger() {
  const [data, setData] = useState<S['InventoryLedgerPage']>();
  const [query, setQuery] = useState('');
  const [reason, setReason] = useState('all');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [appliedReason, setAppliedReason] = useState('all');
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([]);
  const [page, setPage] = useState(1);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  async function load(
    nextStart: string | undefined = undefined,
    nextPage = 1,
    history: (string | undefined)[] = [],
    filterQuery = appliedQuery,
    filterReason = appliedReason,
  ) {
    const result = await api.call('admin.inventory.ledger', {
      query: {
        limit: 25,
        ...(filterQuery ? { q: filterQuery } : {}),
        ...(filterReason !== 'all'
          ? {
              reason: filterReason as
                | 'opening'
                | 'manual_count'
                | 'correction'
                | 'reservation_hold'
                | 'reservation_release'
                | 'reservation_commit'
                | 'refund_restore',
            }
          : {}),
        ...(nextStart ? { cursor: nextStart } : {}),
      },
    });
    setData(result);
    setCursor(nextStart);
    setCursorHistory(history);
    setPage(nextPage);
    setNextCursor(result.pageInfo.nextCursor);
    setAppliedQuery(filterQuery);
    setAppliedReason(filterReason);
  }

  async function nextPage() {
    if (!nextCursor) return;
    await load(nextCursor, page + 1, [...cursorHistory, cursor]);
  }

  async function previousPage() {
    if (!cursorHistory.length) return;
    const history = [...cursorHistory];
    const previousCursor = history.pop();
    await load(previousCursor, page - 1, history);
  }

  useEffect(() => {
    void load(undefined, 1, [], '', 'all').catch((error) =>
      setMessage(
        error instanceof CommerceError
          ? 'دریافت Ledger انجام نشد. شناسه پیگیری: ' + error.requestId
          : 'دریافت Ledger انجام نشد.',
      ),
    );
  }, []);

  const items = data?.items ?? [];
  return (
    <div className="admin-center">
      <div className="page-header">
        <div>
          <h1>Inventory Ledger</h1>
          <p>دفتر تغییرناپذیر گردش موجودی و مانده کل شبکه.</p>
        </div>
      </div>
      {data && (
        <div className="metric-grid">
          <article>
            <b>{data.accountCount}</b>
            <span>Inventory Account</span>
          </article>
          <article>
            <b>{data.totalOnHand}</b>
            <span>On Hand</span>
          </article>
          <article>
            <b>{data.totalReserved}</b>
            <span>Reserved</span>
          </article>
          <article>
            <b>{data.totalAvailable}</b>
            <span>Available</span>
          </article>
          <article>
            <b>{data.movementCount}</b>
            <span>Movement نمایش‌داده‌شده</span>
          </article>
        </div>
      )}
      <section className="editor-section">
        <form
          className="inline-actions"
          onSubmit={(event) => {
            event.preventDefault();
            setMessage('');
            void load(undefined, 1, [], query.trim(), reason).catch((error) =>
              setMessage(
                error instanceof CommerceError
                  ? 'دریافت Ledger انجام نشد. شناسه پیگیری: ' + error.requestId
                  : 'دریافت Ledger انجام نشد.',
              ),
            );
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="محصول، SKU، لوکیشن یا دلیل"
          />
          <select value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="all">همه Reasonها</option>
            <option value="opening">Opening</option>
            <option value="manual_count">Manual Count</option>
            <option value="correction">Correction</option>
            <option value="reservation_hold">Reservation Hold</option>
            <option value="reservation_release">Reservation Release</option>
            <option value="reservation_commit">Reservation Commit</option>
            <option value="refund_restore">Refund Restore</option>
          </select>
          <button type="submit">اعمال فیلتر</button>
        </form>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>زمان</th>
                <th>محصول / SKU</th>
                <th>لوکیشن</th>
                <th>Reason</th>
                <th>Delta</th>
                <th>قبل → بعد</th>
                <th>Reference</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{new Date(item.recordedAt).toLocaleString('fa-IR')}</td>
                  <td>
                    <b>{item.productTitle}</b>
                    <small>{item.skuCode}</small>
                  </td>
                  <td>
                    {item.locationLabel} <small>{item.locationCode}</small>
                  </td>
                  <td>
                    {item.reasonCode}
                    <small>{item.reason}</small>
                  </td>
                  <td dir="ltr">{item.onHandDelta}</td>
                  <td dir="ltr">
                    {item.beforeOnHand} → {item.afterOnHand}
                  </td>
                  <td>{item.sourceReference ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationControls
          page={page}
          canPrevious={cursorHistory.length > 0}
          canNext={Boolean(nextCursor)}
          onPrevious={() =>
            void previousPage().catch(() => setMessage('دریافت صفحه قبل Ledger انجام نشد.'))
          }
          onNext={() =>
            void nextPage().catch(() => setMessage('دریافت صفحه بعد Ledger انجام نشد.'))
          }
        />
      </section>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
