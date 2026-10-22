import { useEffect, useState, type FormEvent } from 'react';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';
import { latinDigits } from '../digits.js';
import { formText } from '../form.js';
import { JalaliDateTimeField } from '../date/JalaliDateTimeField.js';
import { PaginationControls } from '../merchandising/AdminUi.js';

type S = components['schemas'];

function tomanFromRial(value: string | null): string {
  if (!value) return '—';
  return (BigInt(value) / 10n).toLocaleString('fa-IR') + ' تومان';
}

function tomanInputFromRial(value: string | null): string {
  if (!value) return '';
  return (BigInt(value) / 10n).toString();
}

function tomanFromInput(value: string): string {
  return /^[1-9][0-9]*$/.test(value)
    ? BigInt(value).toLocaleString('fa-IR') + ' تومان'
    : 'قیمت معتبر وارد کنید';
}

function faDateTime(value: string | null): string {
  return value
    ? new Intl.DateTimeFormat('fa-IR', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Tehran',
      }).format(new Date(value))
    : 'بدون زمان‌بندی';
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
  const [draftStartsAt, setDraftStartsAt] = useState('');
  const [draftSellingToman, setDraftSellingToman] = useState('');
  const [draftComparisonToman, setDraftComparisonToman] = useState('');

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

  function selectTimeline(item: S['PricingControlItem']) {
    setSelected(item);
    setMessage('');
    void loadHistory(item, undefined, 1, []).catch((error) => setMessage(errorText(error)));
  }

  useEffect(() => {
    void loadControl(undefined, 1, [], '', false).catch((error) => setMessage(errorText(error)));
  }, []);

  useEffect(() => {
    if (!selected) {
      setDraftStartsAt('');
      setDraftSellingToman('');
      setDraftComparisonToman('');
      return;
    }
    setDraftStartsAt(selected.scheduledAt ?? new Date(Date.now() + 60 * 60 * 1000).toISOString());
    setDraftSellingToman(
      tomanInputFromRial(selected.scheduledSellingRial ?? selected.currentSellingRial),
    );
    setDraftComparisonToman(
      tomanInputFromRial(selected.scheduledComparisonRial ?? selected.currentComparisonRial),
    );
  }, [selected]);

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
  const draftSellingValid = /^[1-9][0-9]*$/.test(draftSellingToman);
  const draftComparisonValid = !draftComparisonToman || /^[1-9][0-9]*$/.test(draftComparisonToman);
  const draftComparisonHigher =
    !draftComparisonToman ||
    !draftSellingValid ||
    BigInt(draftComparisonToman) > BigInt(draftSellingToman);
  const draftStartsInFuture =
    Boolean(draftStartsAt) &&
    Number.isFinite(Date.parse(draftStartsAt)) &&
    Date.parse(draftStartsAt) > Date.now();
  const draftReady =
    draftSellingValid && draftComparisonValid && draftComparisonHigher && draftStartsInFuture;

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
          <button type="submit" className="button">
            اعمال فیلتر
          </button>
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
                <tr key={item.timelineId} aria-selected={selected?.timelineId === item.timelineId}>
                  <td>
                    <button
                      type="button"
                      className="pricing-row-select"
                      aria-label={`باز کردن Timeline قیمت ${item.productTitle}، SKU ${item.skuCode}`}
                      onClick={() => selectTimeline(item)}
                    >
                      <b>{item.productTitle}</b>
                      <small>{item.skuCode}</small>
                    </button>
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
          <section className="editor-section pricing-workspace">
            <div className="pricing-workspace__heading">
              <div>
                <span className="pricing-workspace__eyebrow">Timeline قیمت</span>
                <h2>{selected.productTitle}</h2>
                <p>SKU: {selected.skuCode}</p>
              </div>
              <span
                className={
                  selected.scheduledAt ? 'status-badge status-badge--draft' : 'status-badge'
                }
              >
                {selected.scheduledAt ? 'دارای تغییر آینده' : 'فقط قیمت فعلی'}
              </span>
            </div>

            <div className="pricing-state-grid" aria-label="وضعیت Timeline قیمت">
              <article>
                <span>قیمت فروش فعلی</span>
                <strong>{tomanFromRial(selected.currentSellingRial)}</strong>
                <small>
                  {selected.currentComparisonRial
                    ? 'مقایسه‌ای: ' + tomanFromRial(selected.currentComparisonRial)
                    : 'بدون قیمت مقایسه‌ای'}
                </small>
              </article>
              <article>
                <span>تغییر زمان‌بندی‌شده</span>
                <strong>{tomanFromRial(selected.scheduledSellingRial)}</strong>
                <small>{faDateTime(selected.scheduledAt)}</small>
              </article>
              <article>
                <span>پایان اعتبار قیمت فعلی</span>
                <strong>
                  {selected.currentValidTo ? faDateTime(selected.currentValidTo) : 'باز'}
                </strong>
                <small>Revision فعلی: {selected.version}</small>
              </article>
            </div>

            {canChange && selected.currentSellingRial ? (
              <form
                className="pricing-schedule-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!draftReady) {
                    setMessage('اطلاعات پیش‌نمایش معتبر نیست؛ قیمت‌ها و زمان اعمال را بررسی کنید.');
                    return;
                  }
                  const form = new FormData(event.currentTarget);
                  setBusy(true);
                  setMessage('');
                  void api
                    .call('admin.price.schedule', {
                      params: { id: selected.timelineId },
                      version: selected.version,
                      body: {
                        skuId: selected.skuId,
                        startsAt: draftStartsAt,
                        sellingToman: draftSellingToman,
                        comparisonToman: draftComparisonToman || null,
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
                <div className="pricing-schedule-form__fields">
                  <JalaliDateTimeField
                    name="startsAt"
                    label="زمان اعمال قیمت جدید"
                    defaultValue={draftStartsAt}
                    disabled={busy}
                    onValueChange={setDraftStartsAt}
                  />
                  <label>
                    قیمت فروش جدید (تومان)
                    <input
                      name="sellingToman"
                      inputMode="numeric"
                      pattern="[1-9][0-9]*"
                      required
                      disabled={busy}
                      value={draftSellingToman}
                      onChange={(event) =>
                        setDraftSellingToman(latinDigits(event.currentTarget.value.trim()))
                      }
                    />
                  </label>
                  <label>
                    قیمت مقایسه‌ای (تومان، اختیاری)
                    <input
                      name="comparisonToman"
                      inputMode="numeric"
                      pattern="[1-9][0-9]*"
                      disabled={busy}
                      value={draftComparisonToman}
                      onChange={(event) =>
                        setDraftComparisonToman(latinDigits(event.currentTarget.value.trim()))
                      }
                      aria-describedby="pricing-comparison-help"
                    />
                    <small id="pricing-comparison-help">
                      فقط برای نمایش مرجع؛ در صورت ثبت باید از قیمت فروش بیشتر باشد.
                    </small>
                  </label>
                  <label>
                    دلیل تغییر
                    <input name="reason" required maxLength={1000} disabled={busy} />
                  </label>
                </div>

                <aside className="pricing-preview" aria-labelledby="pricing-preview-heading">
                  <div className="pricing-preview__heading">
                    <div>
                      <span>پیش‌نمایش قبل از ثبت</span>
                      <h3 id="pricing-preview-heading">اثر تغییر روی Timeline</h3>
                    </div>
                    <span
                      className={
                        draftReady
                          ? 'status-badge status-badge--published'
                          : 'status-badge status-badge--draft'
                      }
                    >
                      {draftReady ? 'آماده ثبت' : 'نیازمند اصلاح'}
                    </span>
                  </div>
                  <dl>
                    <div>
                      <dt>تا قبل از زمان اعمال</dt>
                      <dd>{tomanFromRial(selected.currentSellingRial)}</dd>
                    </div>
                    <div>
                      <dt>از زمان اعمال</dt>
                      <dd>{tomanFromInput(draftSellingToman)}</dd>
                    </div>
                    <div>
                      <dt>قیمت مقایسه‌ای جدید</dt>
                      <dd>
                        {draftComparisonToman
                          ? tomanFromInput(draftComparisonToman)
                          : 'بدون قیمت مقایسه‌ای'}
                      </dd>
                    </div>
                    <div>
                      <dt>زمان مؤثر شدن</dt>
                      <dd>{faDateTime(draftStartsAt || null)}</dd>
                    </div>
                  </dl>
                  {!draftStartsInFuture && <p role="alert">زمان اعمال باید در آینده باشد.</p>}
                  {!draftComparisonValid && (
                    <p role="alert">قیمت مقایسه‌ای باید یک عدد صحیح مثبت باشد.</p>
                  )}
                  {draftComparisonValid && !draftComparisonHigher && (
                    <p role="alert">قیمت مقایسه‌ای باید از قیمت فروش جدید بیشتر باشد.</p>
                  )}
                  {!draftSellingValid && <p role="alert">قیمت فروش جدید معتبر نیست.</p>}
                  {selected.scheduledAt && (
                    <p className="pricing-preview__replacement">
                      ثبت این تغییر، زمان‌بندی فعلی {faDateTime(selected.scheduledAt)} را با
                      Revision جدید جایگزین می‌کند.
                    </p>
                  )}
                </aside>

                <div className="pricing-schedule-form__actions">
                  <p className="muted">
                    مبلغ‌ها در Admin به تومان نمایش داده می‌شوند؛ مرجع ذخیره‌سازی Pricing همچنان IRR
                    دقیق است.
                  </p>
                  <button
                    type="submit"
                    className="button button--primary"
                    disabled={busy || !draftReady}
                  >
                    {busy
                      ? 'در حال ثبت…'
                      : selected.scheduledAt
                        ? 'تأیید و جایگزینی زمان‌بندی'
                        : 'تأیید و زمان‌بندی قیمت'}
                  </button>
                </div>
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
              onNext={() => void nextHistoryPage().catch((error) => setMessage(errorText(error)))}
            />
          </section>
        </>
      )}

      {message && <p role="status">{message}</p>}
    </div>
  );
}
