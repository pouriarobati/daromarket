import { useEffect, useState } from 'react';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';
import { ActionForm, Field, errorText } from '../forms/ActionForm.js';
import { PaginationControls } from '../merchandising/AdminUi.js';

type S = components['schemas'];
type JobState = S['JobView']['state'];

const stateLabels: Record<JobState, string> = {
  pending: 'در انتظار',
  leased: 'در حال پردازش',
  enqueued: 'در صف',
  completed: 'تکمیل‌شده',
  dead_letter: 'Dead letter',
  resolved: 'حل‌شده',
};

function failureText(error: unknown): string {
  return error instanceof CommerceError ? errorText(error) : 'دریافت وضعیت Jobها انجام نشد.';
}

function formText(data: FormData, key: string): string {
  const value = data.get(key);
  return typeof value === 'string' ? value : '';
}

export function JobOperations({ capabilities }: { capabilities: string[] }) {
  const canManage = capabilities.includes('operations.jobs.manage');
  const [items, setItems] = useState<S['JobView'][]>([]);
  const [state, setState] = useState<JobState | ''>('');
  const [consumerCode, setConsumerCode] = useState('');
  const [cursor, setCursor] = useState<string | undefined>();
  const [history, setHistory] = useState<(string | undefined)[]>([]);
  const [page, setPage] = useState(1);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState('');

  const selected = items.find((item) => item.id === selectedId);

  async function load(
    nextCursorValue: string | undefined = undefined,
    nextPage = 1,
    nextHistory: (string | undefined)[] = [],
  ) {
    setError('');
    const result = await api.call('admin.job.list', {
      query: {
        limit: 25,
        ...(state ? { state } : {}),
        ...(consumerCode.trim() ? { consumerCode: consumerCode.trim() } : {}),
        ...(nextCursorValue ? { cursor: nextCursorValue } : {}),
      },
    });
    setItems(result.items);
    setCursor(nextCursorValue);
    setHistory(nextHistory);
    setPage(nextPage);
    setNextCursor(result.pageInfo.nextCursor);
    setSelectedId((current) => (result.items.some((item) => item.id === current) ? current : ''));
  }

  useEffect(() => {
    void load().catch((failure) => setError(failureText(failure)));
  }, [state]);

  async function applyFilters() {
    await load(undefined, 1, []);
  }

  async function nextPage() {
    if (!nextCursor) return;
    await load(nextCursor, page + 1, [...history, cursor]);
  }

  async function previousPage() {
    if (!history.length) return;
    const nextHistory = [...history];
    const previousCursor = nextHistory.pop();
    await load(previousCursor, page - 1, nextHistory);
  }

  async function refreshJob(id: string) {
    const result = await api.call('admin.job.list', {
      query: {
        limit: 25,
        ...(state ? { state } : {}),
        ...(consumerCode.trim() ? { consumerCode: consumerCode.trim() } : {}),
        ...(cursor ? { cursor } : {}),
      },
    });
    setItems(result.items);
    setNextCursor(result.pageInfo.nextCursor);
    setSelectedId(result.items.some((item) => item.id === id) ? id : '');
  }

  const deadLetterCount = items.filter((item) => item.state === 'dead_letter').length;

  return (
    <div className="job-operations">
      <div className="page-header">
        <div>
          <h1>Job Operations</h1>
          <p>
            پایش Outbox deliveryها و رسیدگی کنترل‌شده به Dead Letterها. Replay و Resolve فقط برای
            Jobهای dead-letter مجاز است و تمام عملیات Audit می‌شود.
          </p>
        </div>
        <button type="button" onClick={() => void load(cursor, page, history)}>
          تازه‌سازی
        </button>
      </div>

      <div className="metric-grid">
        <article className="metric-card">
          <p>Jobهای صفحه فعلی</p>
          <strong>{new Intl.NumberFormat('fa-IR').format(items.length)}</strong>
          <small>حداکثر ۲۵ مورد در هر صفحه</small>
        </article>
        <article className="metric-card metric-card--warning">
          <p>Dead Letter صفحه فعلی</p>
          <strong>{new Intl.NumberFormat('fa-IR').format(deadLetterCount)}</strong>
          <small>نیازمند بررسی اپراتور</small>
        </article>
      </div>

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>فیلتر Jobها</h2>
            <p>فیلترها روی API اعمال می‌شوند و pagination از cursor استفاده می‌کند.</p>
          </div>
        </div>
        <div className="inline-controls">
          <label>
            وضعیت
            <select
              value={state}
              onChange={(event) => {
                setState(event.target.value as JobState | '');
                setHistory([]);
                setPage(1);
              }}
            >
              <option value="">همه وضعیت‌ها</option>
              {Object.entries(stateLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="inline-controls__grow">
            Consumer Code
            <input
              value={consumerCode}
              onChange={(event) => setConsumerCode(event.target.value)}
              placeholder="مثلاً media.processor"
              dir="ltr"
            />
          </label>
          <button
            type="button"
            onClick={() => void applyFilters().catch((failure) => setError(failureText(failure)))}
          >
            اعمال فیلتر
          </button>
        </div>
      </section>

      {error && <p role="alert">{error}</p>}

      <section className="panel-card">
        <div className="data-table-wrap job-operations__table-wrap">
          <table className="data-table data-table--job-operations">
            <thead>
              <tr>
                <th>Consumer</th>
                <th>وضعیت</th>
                <th>Attempt</th>
                <th>Next attempt</th>
                <th>خطای آخر</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td data-label="Consumer">
                    <b dir="ltr">{item.consumerCode}</b>
                    <small dir="ltr">{item.id}</small>
                  </td>
                  <td data-label="وضعیت">
                    <span className={'status-badge status-badge--' + item.state}>
                      {stateLabels[item.state]}
                    </span>
                  </td>
                  <td data-label="Attempt">
                    {new Intl.NumberFormat('fa-IR').format(item.attempts)}
                  </td>
                  <td data-label="Next attempt">
                    {new Date(item.nextAttemptAt).toLocaleString('fa-IR')}
                  </td>
                  <td dir="ltr" data-label="خطای آخر">
                    {item.lastErrorCode ?? '—'}
                  </td>
                  <td data-label="عملیات">
                    {item.state === 'dead_letter' && canManage ? (
                      <button
                        type="button"
                        className="table-action"
                        onClick={() => setSelectedId(item.id)}
                      >
                        رسیدگی
                      </button>
                    ) : (
                      <span className="muted">فقط مشاهده</span>
                    )}
                  </td>
                </tr>
              ))}
              {!items.length && (
                <tr>
                  <td colSpan={6} className="table-empty">
                    Jobی با این فیلترها وجود ندارد.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <PaginationControls
          page={page}
          canPrevious={history.length > 0}
          canNext={Boolean(nextCursor)}
          onPrevious={() => void previousPage().catch((failure) => setError(failureText(failure)))}
          onNext={() => void nextPage().catch((failure) => setError(failureText(failure)))}
        />
      </section>

      {selected && selected.state === 'dead_letter' && canManage && (
        <section className="panel-card job-resolution-panel">
          <div className="panel-card__heading">
            <div>
              <h2>رسیدگی به Dead Letter</h2>
              <p dir="ltr">
                {selected.consumerCode} · {selected.id}
              </p>
            </div>
            <button type="button" onClick={() => setSelectedId('')}>
              بستن
            </button>
          </div>
          <div className="dashboard-columns">
            <ActionForm
              label="Replay Job"
              className="editor-form editor-form--compact"
              action={async (data) => {
                await api.call('admin.job.action', {
                  params: { id: selected.id },
                  version: selected.version,
                  body: {
                    action: 'replay',
                    reason: formText(data, 'reason'),
                  },
                });
                await refreshJob(selected.id);
              }}
            >
              <p>Attemptها صفر می‌شود و Job دوباره به حالت pending برمی‌گردد.</p>
              <Field name="reason" label="دلیل Replay" />
            </ActionForm>

            <ActionForm
              label="Resolve Job"
              className="editor-form editor-form--compact destructive-action-form"
              action={async (data) => {
                await api.call('admin.job.action', {
                  params: { id: selected.id },
                  version: selected.version,
                  body: {
                    action: 'resolve',
                    reason: formText(data, 'reason'),
                    resolutionCode: formText(data, 'resolutionCode'),
                  },
                });
                await refreshJob(selected.id);
              }}
            >
              <p>
                Resolve یعنی این delivery دیگر retry نمی‌شود و تصمیم اپراتور در Audit ثبت می‌شود.
              </p>
              <Field name="resolutionCode" label="Resolution Code" />
              <Field name="reason" label="دلیل Resolve" />
            </ActionForm>
          </div>
        </section>
      )}
    </div>
  );
}
