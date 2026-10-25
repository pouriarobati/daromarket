import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from './api.js';
import { adminErrorText } from './errors/admin-errors.js';
import { createLatestRequest } from './latest-request.js';
import {
  ListFilterToolbar,
  PaginationControls,
  StatusBadge,
  statusLabel,
} from './merchandising/AdminUi.js';
import { formText } from './form.js';

type S = components['schemas'];

const orderStatuses = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
] satisfies readonly S['OrderAdmin']['status'][];

const transitions: Record<S['OrderAdmin']['status'], S['OrderAdmin']['status'][]> = {
  pending: ['confirmed'],
  confirmed: ['processing'],
  processing: ['shipped'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

function toman(irr: string) {
  const value = BigInt(irr);
  return new Intl.NumberFormat('fa-IR').format(value / 10n) + ' تومان';
}

function errorText(error: unknown): string {
  if (error instanceof CommerceError) {
    if (error.code === 'PreconditionFailed')
      return 'اطلاعات سفارش هم‌زمان تغییر کرده است. صفحه را تازه کنید و وضعیت جدید را بررسی کنید.';
    if (error.code === 'InvalidStateTransition')
      return 'تغییر وضعیت سفارش مجاز نیست. مراحل مجاز بعدی را بررسی کنید.';
    if (error.code === 'PermissionDenied')
      return 'اجازه انجام عملیات روی سفارش را ندارید. با مدیر دسترسی‌ها هماهنگ کنید.';
  }
  return adminErrorText(error);
}

export function OrdersAdmin({ id, capabilities }: { id?: string; capabilities: string[] }) {
  const [requests] = useState(createLatestRequest);
  useEffect(() => () => requests.invalidate(), [requests]);
  const [orders, setOrders] = useState<S['OrderAdmin'][]>([]);
  const [detail, setDetail] = useState<S['OrderDetailAdmin']>();
  const [shipment, setShipment] = useState<S['ShipmentView'] | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<S['OrderAdmin']['status'] | ''>('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [appliedStatus, setAppliedStatus] = useState<S['OrderAdmin']['status'] | ''>('');
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([]);
  const [page, setPage] = useState(1);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [noteStatus, setNoteStatus] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);
  const canTransition = capabilities.includes('order.transition');
  const canRefund = capabilities.includes('payment.reconcile');

  async function loadList(
    nextStart: string | undefined = undefined,
    nextPage = 1,
    history: (string | undefined)[] = [],
    filterQuery = appliedQuery,
    filterStatus: S['OrderAdmin']['status'] | '' = appliedStatus,
  ) {
    return requests.run(
      () =>
        api.call('admin.order.list', {
          query: {
            limit: 25,
            ...(filterQuery ? { q: filterQuery } : {}),
            ...(filterStatus ? { status: filterStatus } : {}),
            ...(nextStart ? { cursor: nextStart } : {}),
          },
        }),
      (result) => {
        setOrders(result.items);
        setCursor(nextStart);
        setCursorHistory(history);
        setPage(nextPage);
        setNextCursor(result.pageInfo.nextCursor);
        setAppliedQuery(filterQuery);
        setAppliedStatus(filterStatus);
      },
    );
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
    return requests.run(
      async () => {
        const orderView = await api.call('admin.order.get', { params: { id } });
        let shipmentView: S['ShipmentView'] | null;
        try {
          shipmentView = await api.call('admin.shipment.get', { params: { id } });
        } catch (failure) {
          if (failure instanceof CommerceError && failure.code === 'ResourceNotFound')
            shipmentView = null;
          else throw failure;
        }
        return { orderView, shipmentView };
      },
      ({ orderView, shipmentView }) => {
        setDetail(orderView);
        setShipment(shipmentView);
        setError('');
      },
    );
  }

  useEffect(() => {
    void (id ? loadDetail() : loadList(undefined, 1, [], '', '')).catch((failure) =>
      setError(errorText(failure)),
    );
  }, [id]);

  if (id) {
    if (!detail) return <p role="status">{error || 'در حال دریافت سفارش…'}</p>;
    return (
      <div className="order-workspace">
        <div className="page-header">
          <div>
            <p className="breadcrumb">
              <Link to="/orders">سفارش‌ها</Link> / {detail.orderNumber}
            </p>
            <h1>سفارش {detail.orderNumber}</h1>
            <p>
              {detail.customerName || 'مشتری ناشناس'} ·{' '}
              {detail.customerPhone || detail.customerEmail || '-'}
            </p>
          </div>
          <div className="status-row">
            <StatusBadge status={detail.status} />
            <StatusBadge status={detail.paymentStatus} />
            <StatusBadge status={detail.fulfillmentStatus} />
          </div>
        </div>

        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}

        <section className="admin-card">
          <h2>خلاصه مالی</h2>
          <div className="metric-grid">
            <div>
              <span>جمع کالا</span>
              <b>{toman(detail.subtotalIrr)}</b>
            </div>
            <div>
              <span>تخفیف</span>
              <b>{toman(detail.discountIrr)}</b>
            </div>
            <div>
              <span>ارسال</span>
              <b>
                {detail.shippingMethodCode === 'manual_weight_review'
                  ? 'تعیین و دریافت جداگانه با هماهنگی'
                  : toman(detail.shippingIrr)}
              </b>
            </div>
            <div>
              <span>مبلغ نهایی</span>
              <b>{toman(detail.totalIrr)}</b>
            </div>
          </div>
        </section>

        <section className="admin-card">
          <h2>ارسال و رهگیری</h2>
          {detail.deliveryAddress && (
            <div className="order-delivery-address">
              <h3>نشانی ثبت‌شده سفارش</h3>
              <p>
                {detail.customerName} · {detail.customerPhone}
              </p>
              <p>
                {[
                  detail.deliveryAddress.province,
                  detail.deliveryAddress.city,
                  detail.deliveryAddress.addressLine1,
                  detail.deliveryAddress.addressLine2,
                ]
                  .filter(Boolean)
                  .join('، ')}
              </p>
              <p>
                کد پستی: <bdi>{detail.deliveryAddress.postalCode || 'ثبت نشده'}</bdi>
              </p>
            </div>
          )}
          {shipment ? (
            <>
              <div className="metric-grid">
                <div>
                  <span>روش</span>
                  <b>{shipment.methodName}</b>
                </div>
                <div>
                  <span>وضعیت</span>
                  <StatusBadge status={shipment.status} />
                </div>
                <div>
                  <span>کد رهگیری</span>
                  <b>{shipment.trackingCode || '—'}</b>
                </div>
                <div>
                  <span>مرجع حمل</span>
                  <b>{shipment.carrierReference || '—'}</b>
                </div>
              </div>
              {canTransition && (
                <form
                  className="inline-controls"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const formElement = event.currentTarget;
                    const form = new FormData(formElement);
                    const nextStatus = formText(form, 'status') as S['ShipmentView']['status'];
                    const reason = formText(form, 'reason');
                    if (!reason) return;
                    setError('');
                    void api
                      .call('admin.shipment.update', {
                        params: { id: detail.id },
                        version: shipment.version,
                        body: {
                          status: nextStatus,
                          trackingCode: formText(form, 'trackingCode') || null,
                          carrierReference: formText(form, 'carrierReference') || null,
                          reason,
                        },
                      })
                      .then((next) => {
                        setShipment(next);
                        setMessage('اطلاعات ارسال به‌روزرسانی شد.');
                      })
                      .catch((failure) => setError(errorText(failure)));
                  }}
                >
                  <select name="status" defaultValue={shipment.status}>
                    {['pending', 'ready', 'shipped', 'delivered', 'failed', 'cancelled'].map(
                      (value) => (
                        <option key={value} value={value}>
                          {statusLabel(value)}
                        </option>
                      ),
                    )}
                  </select>
                  <input
                    name="trackingCode"
                    defaultValue={shipment.trackingCode || ''}
                    placeholder="کد رهگیری"
                  />
                  <input
                    name="carrierReference"
                    defaultValue={shipment.carrierReference || ''}
                    placeholder="مرجع شرکت حمل"
                  />
                  <input name="reason" required placeholder="دلیل تغییر" />
                  <button type="submit">ذخیره ارسال</button>
                </form>
              )}
            </>
          ) : (
            <p className="muted">این سفارش قبل از فعال‌شدن Shipping Domain ساخته شده است.</p>
          )}
        </section>

        <section className="admin-card">
          <h2>اقلام سفارش</h2>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>محصول</th>
                  <th>SKU</th>
                  <th>تعداد</th>
                  <th>قیمت واحد</th>
                  <th>جمع</th>
                </tr>
              </thead>
              <tbody>
                {detail.lines.map((line) => (
                  <tr key={line.id}>
                    <td>{line.title}</td>
                    <td>{line.skuCode || '-'}</td>
                    <td>{line.quantity}</td>
                    <td>{toman(line.unitPriceIrr)}</td>
                    <td>{toman(line.lineTotalIrr)}</td>
                  </tr>
                ))}
                {!detail.lines.length && (
                  <tr>
                    <td colSpan={5}>آیتمی ثبت نشده است.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {canTransition && transitions[detail.status].length > 0 && (
          <section className="admin-card">
            <h2>تغییر وضعیت</h2>
            <form
              className="inline-controls"
              onSubmit={(event) => {
                event.preventDefault();
                const formElement = event.currentTarget;
                const form = new FormData(formElement);
                const target = formText(form, 'target') as S['OrderAdmin']['status'];
                const reason = formText(form, 'reason');
                if (!reason || !transitions[detail.status].includes(target)) return;
                setError('');
                setMessage('');
                void api
                  .call('admin.order.transition', {
                    params: { id: detail.id },
                    version: detail.version,
                    body: { status: target, reason },
                  })
                  .then((next) => {
                    formElement.reset();
                    setDetail(next);
                    setMessage('وضعیت سفارش به‌روزرسانی شد.');
                  })
                  .catch((failure) => setError(errorText(failure)));
              }}
            >
              <label>
                وضعیت جدید
                <select name="target" required defaultValue="">
                  <option value="" disabled>
                    انتخاب وضعیت
                  </option>
                  {transitions[detail.status].map((target) => (
                    <option key={target} value={target}>
                      {statusLabel(target)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="inline-controls__grow">
                دلیل تغییر
                <input
                  name="reason"
                  required
                  maxLength={1000}
                  placeholder="دلیل عملیاتی تغییر وضعیت"
                />
              </label>
              <button type="submit" className="button button--primary">
                ثبت تغییر وضعیت
              </button>
            </form>
          </section>
        )}

        {canTransition && !['shipped', 'delivered', 'cancelled'].includes(detail.status) && (
          <section className="admin-card">
            <h2>لغو / بازپرداخت</h2>
            <p className="muted">
              {detail.paymentStatus === 'paid'
                ? 'لغو سفارش پرداخت‌شده فقط از مسیر بازپرداخت انجام می‌شود.'
                : detail.paymentStatus === 'authorized'
                  ? 'پرداخت در وضعیت authorized است و تا تعیین تکلیف PSP امکان لغو خودکار ندارد.'
                  : detail.paymentStatus === 'refund_pending'
                    ? 'درخواست بازپرداخت ثبت شده و منتظر نتیجه درگاه است.'
                    : 'لغو سفارش، رزرو موجودی را آزاد می‌کند.'}
            </p>
            <form
              className="destructive-action-form"
              onSubmit={(event) => {
                event.preventDefault();
                const formElement = event.currentTarget;
                const form = new FormData(formElement);
                const reason = formText(form, 'reason');
                if (!reason) return;
                setError('');
                setMessage('');
                void api
                  .call('admin.order.cancel', {
                    params: { id: detail.id },
                    version: detail.version,
                    body: { reason },
                  })
                  .then((result) => {
                    formElement.reset();
                    setDetail(result.order);
                    setMessage(
                      result.refund
                        ? 'درخواست بازپرداخت ثبت شد و منتظر نتیجه درگاه است.'
                        : 'سفارش لغو و رزرو موجودی آزاد شد.',
                    );
                  })
                  .catch((failure) => setError(errorText(failure)));
              }}
            >
              <label className="destructive-action-form__reason">
                دلیل لغو / بازپرداخت
                <textarea
                  name="reason"
                  rows={2}
                  required
                  maxLength={1000}
                  placeholder="دلیل این عملیات را برای Audit Log ثبت کنید"
                />
              </label>
              <label className="destructive-action-form__confirm">
                <input
                  type="checkbox"
                  required
                  disabled={
                    detail.paymentStatus === 'authorized' ||
                    detail.paymentStatus === 'refund_pending' ||
                    (detail.paymentStatus === 'paid' && !canRefund)
                  }
                />
                تأیید می‌کنم این عملیات روی سفارش و موجودی/پرداخت اثر می‌گذارد.
              </label>
              <button
                type="submit"
                className="button button--danger"
                disabled={
                  detail.paymentStatus === 'authorized' ||
                  detail.paymentStatus === 'refund_pending' ||
                  (detail.paymentStatus === 'paid' && !canRefund)
                }
              >
                {detail.paymentStatus === 'paid' ? 'درخواست بازپرداخت و لغو' : 'لغو سفارش'}
              </button>
            </form>
          </section>
        )}

        <section className="admin-card">
          <h2>یادداشت‌های داخلی</h2>
          <p role="status">{noteStatus}</p>
          {canTransition && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const formElement = event.currentTarget;
                const form = new FormData(formElement);
                const body = formText(form, 'body');
                if (!body) return;
                if (noteBusy) return;
                setNoteBusy(true);
                setNoteStatus('');
                setError('');
                void api
                  .call('admin.order.note', { params: { id: detail.id }, body: { body } })
                  .then(async () => {
                    formElement.reset();
                    await loadDetail();
                    setNoteStatus('یادداشت ثبت شد.');
                  })
                  .catch((failure) => setNoteStatus(errorText(failure)))
                  .finally(() => setNoteBusy(false));
              }}
            >
              <textarea name="body" rows={3} maxLength={4000} required />
              <button type="submit" disabled={noteBusy}>
                {noteBusy ? 'در حال ثبت…' : 'ثبت یادداشت'}
              </button>
            </form>
          )}
          <ul className="timeline-list">
            {detail.notes.map((note) => (
              <li key={note.id}>
                <b>{new Date(note.createdAt).toLocaleString('fa-IR')}</b>
                <span>{note.body}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="admin-card">
          <h2>تاریخچه وضعیت</h2>
          <ul className="timeline-list">
            {detail.history.map((entry) => (
              <li key={entry.id}>
                <b>
                  {entry.fromStatus || 'شروع'} → {entry.toStatus}
                </b>
                <span>{entry.reason}</span>
                <small>{new Date(entry.occurredAt).toLocaleString('fa-IR')}</small>
              </li>
            ))}
          </ul>
        </section>
      </div>
    );
  }

  return (
    <div className="order-workspace">
      <div className="page-header">
        <div>
          <h1>Order Operations Workspace</h1>
          <p>مدیریت سفارش‌ها، وضعیت اجرا و رسیدگی اپراتوری.</p>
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
            placeholder="شماره سفارش، نام، موبایل یا ایمیل"
          />
        </label>
        <label>
          وضعیت سفارش
          <select
            value={status}
            onChange={(event) =>
              setStatus(orderStatuses.find((item) => item === event.target.value) ?? '')
            }
          >
            <option value="">همه وضعیت‌ها</option>
            {Object.keys(transitions).map((item) => (
              <option key={item} value={item}>
                {statusLabel(item)}
              </option>
            ))}
          </select>
        </label>
      </ListFilterToolbar>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>شماره</th>
              <th>مشتری</th>
              <th>وضعیت</th>
              <th>پرداخت</th>
              <th>مبلغ</th>
              <th>زمان</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id}>
                <td>
                  <b>{order.orderNumber}</b>
                </td>
                <td>{order.customerName || order.customerPhone || order.customerEmail || '-'}</td>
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
                    باز کردن
                  </Link>
                </td>
              </tr>
            ))}
            {!orders.length && (
              <tr>
                <td colSpan={7}>
                  <div className="table-empty">سفارشی پیدا نشد.</div>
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
