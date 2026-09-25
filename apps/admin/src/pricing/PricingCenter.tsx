import { useEffect, useState, type FormEvent } from 'react';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';
import { formText } from '../form.js';
import { JalaliDateTimeField } from '../date/JalaliDateTimeField.js';
import { PaginationControls } from '../merchandising/AdminUi.js';

type S = components['schemas'];

function tomanFromRial(value: string | null): string {
  if (!value) return '—';
  return (BigInt(value) / 10n).toLocaleString('fa-IR') + ' تومان';
}

function errorText(error: unknown): string {
  return error instanceof CommerceError
    ? 'عملیات انجام نشد. شناسه پیگیری: ' + error.requestId
    : 'عملیات انجام نشد.';
}

export function PricingCenter({ capabilities }: { capabilities: string[] }) {
  const canChange = capabilities.includes('pricing.change');
  const [data, setData] = useState<S['PricingControlPage']>();
  const [selected, setSelected] = useState<S['PricingControlItem']>();
  const [history, setHistory] = useState<S['PriceRevision'][]>([]);
  const [query, setQuery] = useState('');
  const [scheduledOnly, setScheduledOnly] = useState(false);
  const [appliedQuery, setAppliedQuery] = useState('');
  const [appliedScheduledOnly, setAppliedScheduledOnly] = useState(false);
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([]);
  const [page, setPage] = useState(1);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [historyCursor, setHistoryCursor] = useState<string | undefined>(undefined);
  const [historyCursorHistory, setHistoryCursorHistory] = useState<(string | undefined)[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyNextCursor, setHistoryNextCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function loadControl(
    nextStart: string | undefined = undefined,
    nextPage = 1,
    historyStack: (string | undefined)[] = [],
    filterQuery = appliedQuery,
    filterScheduledOnly = appliedScheduledOnly,
  ) {
    const result = await api.call('admin.pricing.control', {
      query: {
        limit: 25,
        ...(filterQuery ? { q: filterQuery } : {}),
        scheduledOnly: filterScheduledOnly ? 'true' : 'false',
        ...(nextStart ? { cursor: nextStart } : {}),
      },
    });
    setData(result);
    setCursor(nextStart);
    setCursorHistory(historyStack);
    setPage(nextPage);
    setNextCursor(result.pageInfo.nextCursor);
    setAppliedQuery(filterQuery);
    setAppliedScheduledOnly(filterScheduledOnly);
    return result;
  }

  async function loadHistory(
    item: S['PricingControlItem'],
    nextStart: string | undefined = undefined,
    nextPage = 1,
    historyStack: (string | undefined)[] = [],
  ) {
    const result = await api.call('admin.price.history', {
      params: { id: item.timelineId },
      query: { limit: 25, ...(nextStart ? { cursor: nextStart } : {}) },
    });
    setHistory(result.items);
    setHistoryCursor(nextStart);
    setHistoryCursorHistory(historyStack);
    setHistoryPage(nextPage);
    setHistoryNextCursor(result.pageInfo.nextCursor);
  }

  async function nextPage() {
    if (!nextCursor) return;
    setSelected(undefined);
    setHistory([]);
    await loadControl(nextCursor, page + 1, [...cursorHistory, cursor]);
  }

  async function previousPage() {
    if (!cursorHistory.length) return;
    const stack = [...cursorHistory];
    const previousCursor = stack.pop();
    setSelected(undefined);
    setHistory([]);
    await loadControl(previousCursor, page - 1, stack);
  }

  async function nextHistoryPage() {
    if (!selected || !historyNextCursor) return;
    await loadHistory(selected, historyNextCursor, historyPage + 1, [
      ...historyCursorHistory,
      historyCursor,
    ]);
  }

  async function previousHistoryPage() {
    if (!selected || !historyCursorHistory.length) return;
    const stack = [...historyCursorHistory];
    const previousCursor = stack.pop();
    await loadHistory(selected, previousCursor, historyPage - 1, stack);
  }

  async function refreshSelected() {
    const next = await loadControl(undefined, 1, [], appliedQuery, appliedScheduledOnly);
    if (!selected) return;
    const current = next.items.find((item) => item.timelineId === selected.timelineId);
    setSelected(current);
    if (current) await loadHistory(current);
    else setHistory([]);
  }

  useEffect(() => {
    void loadControl(undefined, 1, [], '', false).catch((error) => setMessage(errorText(error)));
  }, []);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSelected(undefined);
    setHistory([]);
    setMessage('');
    void loadControl(undefined, 1, [], query.trim(), scheduledOnly).catch((error) =>
      setMessage(errorText(error)),
    );
  }

  const items = data?.items ?? [];

  return (
    <div className="admin-center">
      <div className="page-header">
        <div>
          <h1>Price History & Scheduled Pricing</h1>
          <p>تاریخچه Revisionهای قیمت و زمان‌بندی تغییر قیمت روی Timeline اصلی Pricing.</p>
        </div>
      </div>

      {data && (
        <div className="metric-grid">
          <article>
            <b>{data.count}</b>
            <span>Price Timeline</span>
          </article>
          <article>
            <b>{data.scheduledCount}</b>
            <span>زمان‌بندی فعال</span>
          </article>
          <article>
            <b>{data.unpricedCount}</b>
            <span>بدون قیمت فعلی</span>
          </article>
        </div>
      )}

      <section className="editor-section">
        <form className="inline-actions" onSubmit={applyFilters}>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="جستجو با محصول یا SKU"
          />
          <label>
            <input
              type="checkbox"
              checked={scheduledOnly}
              onChange={(event) => setScheduledOnly(event.target.checked)}
            />
            فقط زمان‌بندی‌شده‌ها
          </label>
          <button type="submit" className="button">اعمال فیلتر</button>
        </form>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>محصول / SKU</th>
                <th>قیمت فعلی</th>
                <th>قیمت آینده</th>
                <th>زمان اعمال</th>
                <th>Revision</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item.timelineId}
                  onClick={() => {
                    setSelected(item);
                    setMessage('');
                    void loadHistory(item, undefined, 1, []).catch((error) =>
                      setMessage(errorText(error)),
                    );
                  }}
                >
                  <td>
                    <b>{item.productTitle}</b>
                    <small>{item.skuCode}</small>
                  </td>
                  <td>{tomanFromRial(item.currentSellingRial)}</td>
                  <td>{tomanFromRial(item.scheduledSellingRial)}</td>
                  <td>
                    {item.scheduledAt ? new Date(item.scheduledAt).toLocaleString('fa-IR') : '—'}
                  </td>
                  <td>{item.revisionCount}</td>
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
        <>
          <section className="editor-section">
            <h2>
              Timeline: {selected.productTitle} / {selected.skuCode}
            </h2>
            {canChange && selected.currentSellingRial ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  const comparison = formText(form, 'comparisonToman');
                  setBusy(true);
                  setMessage('');
                  void api
                    .call('admin.price.schedule', {
                      params: { id: selected.timelineId },
                      version: selected.version,
                      body: {
                        skuId: selected.skuId,
                        startsAt: formText(form, 'startsAt'),
                        sellingToman: formText(form, 'sellingToman'),
                        comparisonToman: comparison || null,
                        reason: formText(form, 'reason'),
                      },
                    })
                    .then(
                      async () => {
                        await refreshSelected();
                        setMessage('تغییر قیمت زمان‌بندی شد.');
                      },
                      (error) => setMessage(errorText(error)),
                    )
                    .finally(() => setBusy(false));
                }}
              >
                <div className="form-grid">
                  <JalaliDateTimeField
                    name="startsAt"
                    label="زمان اعمال قیمت جدید"
                    defaultValue={new Date(Date.now() + 60 * 60 * 1000).toISOString()}
                    disabled={busy}
                  />
                  <label>
                    قیمت جدید (تومان)
                    <input
                      name="sellingToman"
                      inputMode="numeric"
                      pattern="[1-9][0-9]*"
                      required
                      disabled={busy}
                    />
                  </label>
                  <label>
                    قیمت مقایسه‌ای (تومان، اختیاری)
                    <input
                      name="comparisonToman"
                      inputMode="numeric"
                      pattern="[1-9][0-9]*"
                      disabled={busy}
                    />
                  </label>
                  <label>
                    دلیل تغییر
                    <input name="reason" required maxLength={1000} disabled={busy} />
                  </label>
                </div>
                <p className="muted">
                  قیمت فعلی تا زمان انتخاب‌شده معتبر می‌ماند و قیمت جدید از همان لحظه به‌صورت خودکار
                  مؤثر می‌شود.
                </p>
                <button type="submit" className="button button--primary" disabled={busy}>
                  {busy
                    ? 'در حال ثبت…'
                    : selected.scheduledAt
                      ? 'جایگزینی زمان‌بندی'
                      : 'زمان‌بندی قیمت'}
                </button>
              </form>
            ) : (
              <p className="muted">برای زمان‌بندی ابتدا باید قیمت فعلی معتبر وجود داشته باشد.</p>
            )}
          </section>

          <section className="editor-section">
            <h2>Price History</h2>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Revision</th>
                    <th>زمان ثبت</th>
                    <th>Periods</th>
                    <th>دلیل</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((revision) => (
                    <tr key={revision.id}>
                      <td>{revision.revisionNumber}</td>
                      <td>{new Date(revision.recordedAt).toLocaleString('fa-IR')}</td>
                      <td>
                        {revision.periods.map((period) => (
                          <div key={period.id}>
                            {new Date(period.validFrom).toLocaleString('fa-IR')} →{' '}
                            {period.validTo
                              ? new Date(period.validTo).toLocaleString('fa-IR')
                              : '∞'}
                            : {tomanFromRial(period.selling.minor)}
                          </div>
                        ))}
                      </td>
                      <td>{revision.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationControls
              page={historyPage}
              canPrevious={historyCursorHistory.length > 0}
              canNext={Boolean(historyNextCursor)}
              onPrevious={() =>
                void previousHistoryPage().catch((error) => setMessage(errorText(error)))
              }
              onNext={() =>
                void nextHistoryPage().catch((error) => setMessage(errorText(error)))
              }
            />
          </section>
        </>
      )}

      {message && <p role="status">{message}</p>}
    </div>
  );
}
