import { useEffect, useMemo, useState } from 'react';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';
import { JalaliDateTimeField } from '../date/JalaliDateTimeField.js';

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
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function refresh() {
    const next = await api.call('admin.pricing.control');
    setData(next);
    if (selected) {
      const current = next.items.find((item) => item.timelineId === selected.timelineId);
      setSelected(current);
      if (current) await loadHistory(current);
    }
  }

  async function loadHistory(item: S['PricingControlItem']) {
    const page = await api.call('admin.price.history', {
      params: { id: item.timelineId },
      query: { limit: 25 },
    });
    setHistory(page.items);
  }

  useEffect(() => {
    void api.call('admin.pricing.control').then(setData, (error) => setMessage(errorText(error)));
  }, []);

  const items = useMemo(
    () =>
      (data?.items ?? []).filter(
        (item) =>
          (!scheduledOnly || item.scheduledAt) &&
          (!query ||
            (item.productTitle + ' ' + item.skuCode)
              .toLocaleLowerCase('fa')
              .includes(query.toLocaleLowerCase('fa'))),
      ),
    [data, query, scheduledOnly],
  );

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
        <div className="inline-actions">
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
        </div>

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
                    void loadHistory(item).catch((error) => setMessage(errorText(error)));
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
                  const comparison = String(form.get('comparisonToman') ?? '').trim();
                  setBusy(true);
                  setMessage('');
                  void api
                    .call('admin.price.schedule', {
                      params: { id: selected.timelineId },
                      version: selected.version,
                      body: {
                        skuId: selected.skuId,
                        startsAt: String(form.get('startsAt')),
                        sellingToman: String(form.get('sellingToman') ?? '').trim(),
                        comparisonToman: comparison || null,
                        reason: String(form.get('reason') ?? '').trim(),
                      },
                    })
                    .then(
                      async () => {
                        await refresh();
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
          </section>
        </>
      )}

      {message && <p role="status">{message}</p>}
    </div>
  );
}
