import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from './api.js';
import { adminErrorText } from './errors/admin-errors.js';
import {
  ListFilterToolbar,
  PaginationControls,
  StatusBadge,
  statusLabel,
} from './merchandising/AdminUi.js';
import { formText } from './form.js';

type S = components['schemas'];

function toman(irr: string) {
  return new Intl.NumberFormat('fa-IR').format(BigInt(irr) / 10n) + ' تومان';
}

function errorText(error: unknown): string {
  if (error instanceof CommerceError) {
    if (error.code === 'PermissionDenied')
      return 'اجازه مشاهده اطلاعات مشتریان را ندارید. از مدیر بخواهید مجوز لازم را بررسی کند.';
    if (error.code === 'ResourceNotFound')
      return 'مشتری پیدا نشد. به فهرست مشتریان برگردید و دوباره انتخاب کنید.';
  }
  return adminErrorText(error);
}

export function Customer360({ id, capabilities }: { id?: string; capabilities: string[] }) {
  const [items, setItems] = useState<S['CustomerSummaryAdmin'][]>([]);
  const [detail, setDetail] = useState<S['Customer360Admin']>();
  const [customerShipments, setCustomerShipments] = useState<
    Record<string, S['ShipmentView'] | null>
  >({});
  const [shipmentsLoading, setShipmentsLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<S['CustomerSummaryAdmin']['status'] | ''>('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [appliedStatus, setAppliedStatus] = useState<S['CustomerSummaryAdmin']['status'] | ''>('');
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([]);
  const [page, setPage] = useState(1);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const canPii = capabilities.includes('customer.pii.read');

  async function loadList(
    nextStart: string | undefined = undefined,
    nextPage = 1,
    history: (string | undefined)[] = [],
    filterQuery = appliedQuery,
    filterStatus: S['CustomerSummaryAdmin']['status'] | '' = appliedStatus,
  ) {
    const result = await api.call('admin.customer.list', {
      query: {
        limit: 25,
        ...(filterQuery ? { q: filterQuery } : {}),
        ...(filterStatus ? { status: filterStatus } : {}),
        ...(nextStart ? { cursor: nextStart } : {}),
      },
    });
    setItems(result.items);
    setCursor(nextStart);
    setCursorHistory(history);
    setPage(nextPage);
    setNextCursor(result.pageInfo.nextCursor);
    setAppliedQuery(filterQuery);
    setAppliedStatus(filterStatus);
  }

  async function nextPage() {
    if (!nextCursor) return;
    await loadList(nextCursor, page + 1, [...cursorHistory, cursor]);
  }

  async function previousPage() {
    if (!cursorHistory.length) return;
    const history = [...cursorHistory];
    const previousCursor = history.pop();
    await loadList(previousCursor, page - 1, history);
  }

  async function loadDetail() {
    if (!id) return;
    const customer = await api.call('admin.customer.get', { params: { id } });
    setDetail(customer);
    setShipmentsLoading(true);
    try {
      const results = await Promise.all(
        customer.orders.map(async (order) => {
          try {
            const shipment = await api.call('admin.shipment.get', { params: { id: order.id } });
            return [order.id, shipment] as const;
          } catch (failure) {
            if (failure instanceof CommerceError && failure.code === 'ResourceNotFound')
              return [order.id, null] as const;
            throw failure;
          }
        }),
      );
      setCustomerShipments(Object.fromEntries(results));
    } finally {
      setShipmentsLoading(false);
    }
  }

  useEffect(() => {
    void (id ? loadDetail() : loadList(undefined, 1, [], '', '')).catch((failure) =>
      setError(errorText(failure)),
    );
  }, [id]);

  if (id) {
    if (!detail) return <p role="status">{error || 'در حال دریافت پروفایل مشتری…'}</p>;
    return (
      <div className="customer-360">
        <div className="page-header">
          <div>
            <p className="breadcrumb">
              <Link to="/customers">مشتریان</Link> / {detail.displayName || detail.id.slice(0, 8)}
            </p>
            <h1>{detail.displayName || 'مشتری بدون نام'}</h1>
            <p>{detail.contactHint || 'اطلاعات تماس ثبت نشده است'}</p>
          </div>
          <StatusBadge status={detail.status} />
        </div>

        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}

        <section className="admin-card">
          <h2>Customer Snapshot</h2>
          <div className="metric-grid">
            <div>
              <span>تعداد سفارش</span>
              <b>{new Intl.NumberFormat('fa-IR').format(detail.orderCount)}</b>
            </div>
            <div>
              <span>ارزش سفارش‌ها</span>
              <b>{toman(detail.lifetimeSpendIrr)}</b>
            </div>
            <div>
              <span>آخرین سفارش</span>
              <b>
                {detail.lastOrderAt
                  ? new Date(detail.lastOrderAt).toLocaleDateString('fa-IR')
                  : '-'}
              </b>
            </div>
            <div>
              <span>رضایت مارکتینگ</span>
              <b>{detail.marketingConsent ? 'دارد' : 'ندارد'}</b>
            </div>
          </div>
        </section>

        <section className="admin-card">
          <h2>اطلاعات هویتی</h2>
          {canPii ? (
            <dl className="definition-grid">
              <div>
                <dt>موبایل</dt>
                <dd>{detail.phone || '-'}</dd>
              </div>
              <div>
                <dt>ایمیل</dt>
                <dd>{detail.email || '-'}</dd>
              </div>
              <div>
                <dt>شناسه مشتری</dt>
                <dd>
                  <code>{detail.id}</code>
                </dd>
              </div>
              <div>
                <dt>تاریخ عضویت</dt>
                <dd>{new Date(detail.createdAt).toLocaleString('fa-IR')}</dd>
              </div>
            </dl>
          ) : (
            <div className="empty-state">
              <b>PII محدود شده است</b>
              <span>برای مشاهده موبایل و ایمیل به دسترسی customer.pii.read نیاز است.</span>
            </div>
          )}
        </section>

        <section className="admin-card">
          <h2>سفارش‌های اخیر</h2>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>شماره سفارش</th>
                  <th>وضعیت</th>
                  <th>پرداخت</th>
                  <th>مبلغ</th>
                  <th>زمان</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {detail.orders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.orderNumber}</td>
                    <td>
                      <StatusBadge status={order.status} />
                    </td>
                    <td>
                      <StatusBadge status={order.paymentStatus} />
                    </td>
                    <td>{toman(order.totalIrr)}</td>
                    <td>{new Date(order.createdAt).toLocaleString('fa-IR')}</td>
                    <td>
                      <Link className="table-action" to={'/orders/' + order.id}>
                        سفارش
                      </Link>
                    </td>
                  </tr>
                ))}
                {!detail.orders.length && (
                  <tr>
                    <td colSpan={6}>سفارشی ثبت نشده است.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-card">
          <h2>ارسال‌های مشتری</h2>
          <p>
            مرسوله‌های مرتبط با سفارش‌های اخیر این مشتری؛ برای مشاهده جزئیات کامل وارد سفارش شوید.
          </p>
          {shipmentsLoading && <p role="status">در حال دریافت اطلاعات مرسوله‌ها…</p>}
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>شماره سفارش</th>
                  <th>روش ارسال</th>
                  <th>وضعیت مرسوله</th>
                  <th>کد رهگیری</th>
                  <th>ثبت در سرویس</th>
                  <th>جزئیات</th>
                </tr>
              </thead>
              <tbody>
                {detail.orders
                  .filter((order) => customerShipments[order.id])
                  .map((order) => {
                    const shipment = customerShipments[order.id]!;
                    return (
                      <tr key={order.id}>
                        <td>{order.orderNumber}</td>
                        <td>{shipment.methodName}</td>
                        <td>
                          <StatusBadge status={shipment.status} />
                        </td>
                        <td>
                          <bdi dir="ltr">{shipment.trackingCode || 'صادر نشده'}</bdi>
                        </td>
                        <td>{shipment.registrationState}</td>
                        <td>
                          <Link className="table-action" to={'/orders/' + order.id}>
                            مشاهده مرسوله
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                {!shipmentsLoading &&
                  !detail.orders.some((order) => customerShipments[order.id]) && (
                    <tr>
                      <td colSpan={6}>برای سفارش‌های اخیر این مشتری مرسوله‌ای پیدا نشد.</td>
                    </tr>
                  )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-card">
          <h2>یادداشت پشتیبانی</h2>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const body = formText(form, 'body');
              if (!body) return;
              setError('');
              void api
                .call('admin.customer.note', { params: { id: detail.id }, body: { body } })
                .then(async () => {
                  event.currentTarget.reset();
                  await loadDetail();
                  setMessage('یادداشت مشتری ثبت شد.');
                })
                .catch((failure) => setError(errorText(failure)));
            }}
          >
            <textarea name="body" rows={3} maxLength={4000} required />
            <button type="submit">ثبت یادداشت</button>
          </form>
          <ul className="timeline-list">
            {detail.notes.map((note) => (
              <li key={note.id}>
                <b>{new Date(note.createdAt).toLocaleString('fa-IR')}</b>
                <span>{note.body}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    );
  }

  return (
    <div className="customer-360">
      <div className="page-header">
        <div>
          <h1>Customer 360 View</h1>
          <p>نمای یکپارچه مشتری، سفارش‌ها، ارزش خرید و یادداشت‌های پشتیبانی.</p>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <ListFilterToolbar
        hasActiveFilters={Boolean(appliedQuery || appliedStatus)}
        onApply={() => loadList(undefined, 1, [], query.trim(), status)}
        onClear={async () => {
          setQuery('');
          setStatus('');
          await loadList(undefined, 1, [], '', '');
        }}
      >
        <label>
          جستجو
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={canPii ? 'نام، موبایل یا ایمیل' : 'نام مشتری'}
          />
        </label>
        <label>
          وضعیت مشتری
          <select
            value={status}
            onChange={(event) =>
              setStatus(
                event.target.value === 'active' || event.target.value === 'blocked'
                  ? event.target.value
                  : '',
              )
            }
          >
            <option value="">همه وضعیت‌ها</option>
            <option value="active">{statusLabel('active')}</option>
            <option value="blocked">{statusLabel('blocked')}</option>
          </select>
        </label>
      </ListFilterToolbar>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>مشتری</th>
              <th>تماس</th>
              <th>وضعیت</th>
              <th>مارکتینگ</th>
              <th>عضویت</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((customer) => (
              <tr key={customer.id}>
                <td>
                  <b>{customer.displayName || 'بدون نام'}</b>
                  <small>{customer.id.slice(0, 8)}</small>
                </td>
                <td>{customer.contactHint || '-'}</td>
                <td>
                  <StatusBadge status={customer.status} />
                </td>
                <td>{customer.marketingConsent ? 'بله' : 'خیر'}</td>
                <td>{new Date(customer.createdAt).toLocaleDateString('fa-IR')}</td>
                <td>
                  <Link className="table-action" to={'/customers/' + customer.id}>
                    نمای ۳۶۰
                  </Link>
                </td>
              </tr>
            ))}
            {!items.length && (
              <tr>
                <td colSpan={6}>
                  <div className="table-empty">مشتری‌ای پیدا نشد.</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <PaginationControls
        page={page}
        canPrevious={cursorHistory.length > 0}
        canNext={Boolean(nextCursor)}
        onPrevious={() => void previousPage().catch((failure) => setError(errorText(failure)))}
        onNext={() => void nextPage().catch((failure) => setError(errorText(failure)))}
      />
    </div>
  );
}
