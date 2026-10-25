import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from './api.js';
import { adminErrorText } from './errors/admin-errors.js';
import { PaginationControls, StatusBadge } from './merchandising/AdminUi.js';

type S = components['schemas'];

function toman(irr: string) {
  return new Intl.NumberFormat('fa-IR').format(BigInt(irr) / 10n) + ' تومان';
}

function errorText(error: unknown): string {
  if (error instanceof CommerceError) {
    if (error.code === 'PermissionDenied')
      return 'اجازه مشاهده پرداخت‌ها را ندارید. از مدیر بخواهید مجوز لازم را بررسی کند.';
    if (error.code === 'ResourceNotFound')
      return 'پرداخت پیدا نشد. به فهرست پرداخت‌ها برگردید و مورد را دوباره انتخاب کنید.';
  }
  return adminErrorText(error);
}

export function PaymentsAdmin({ id }: { id?: string }) {
  const [items, setItems] = useState<S['PaymentAdmin'][]>([]);
  const [detail, setDetail] = useState<S['PaymentDetailAdmin']>();
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([]);
  const [page, setPage] = useState(1);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function loadList(
    nextStart: string | undefined = undefined,
    nextPage = 1,
    history: (string | undefined)[] = [],
  ) {
    const result = await api.call('admin.payment.list', {
      query: { limit: 25, ...(nextStart ? { cursor: nextStart } : {}) },
    });
    setItems(result.items);
    setCursor(nextStart);
    setCursorHistory(history);
    setPage(nextPage);
    setNextCursor(result.pageInfo.nextCursor);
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

  useEffect(() => {
    void (
      id ? api.call('admin.payment.get', { params: { id } }).then(setDetail) : loadList()
    ).catch((failure) => setError(errorText(failure)));
  }, [id]);

  if (id) {
    if (!detail) return <p role="status">{error || 'در حال دریافت پرداخت…'}</p>;
    return (
      <div className="payment-workspace">
        <div className="page-header">
          <div>
            <p className="breadcrumb">
              <Link to="/payments">پرداخت‌ها</Link> / {detail.orderNumber}
            </p>
            <h1>پرداخت سفارش {detail.orderNumber}</h1>
            <p>{toman(detail.amountIrr)}</p>
          </div>
          <StatusBadge status={detail.state} />
        </div>
        {error && <p role="alert">{error}</p>}
        <section className="admin-card">
          <h2>خلاصه پرداخت</h2>
          <div className="definition-grid">
            <div>
              <dt>شناسه پرداخت</dt>
              <dd>
                <code>{detail.id}</code>
              </dd>
            </div>
            <div>
              <dt>سفارش</dt>
              <dd>
                <Link to={'/orders/' + detail.orderId}>{detail.orderNumber}</Link>
              </dd>
            </div>
            <div>
              <dt>مبلغ</dt>
              <dd>{toman(detail.amountIrr)}</dd>
            </div>
            <div>
              <dt>وضعیت</dt>
              <dd>
                <StatusBadge status={detail.state} />
              </dd>
            </div>
          </div>
        </section>
        <section className="admin-card">
          <h2>تلاش‌های پرداخت</h2>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>درگاه</th>
                  <th>وضعیت</th>
                  <th>مرجع پرداخت</th>
                  <th>علت عدم موفقیت</th>
                  <th>زمان</th>
                </tr>
              </thead>
              <tbody>
                {detail.attempts.map((attempt) => (
                  <tr key={attempt.id}>
                    <td>{attempt.attemptNo}</td>
                    <td>{attempt.providerCode}</td>
                    <td>
                      <StatusBadge status={attempt.state} />
                    </td>
                    <td>{attempt.providerReference || '-'}</td>
                    <td>{attempt.failureCode || '-'}</td>
                    <td>{new Date(attempt.createdAt).toLocaleString('fa-IR')}</td>
                  </tr>
                ))}
                {!detail.attempts.length && (
                  <tr>
                    <td colSpan={6}>Attempt ثبت نشده است.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
        <section className="admin-card">
          <h2>بازپرداخت‌ها</h2>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>وضعیت</th>
                  <th>مبلغ</th>
                  <th>دلیل</th>
                  <th>مرجع بازپرداخت</th>
                  <th>علت عدم موفقیت</th>
                </tr>
              </thead>
              <tbody>
                {detail.refunds.map((refund) => (
                  <tr key={refund.id}>
                    <td>
                      <StatusBadge status={refund.state} />
                    </td>
                    <td>{toman(refund.amountIrr)}</td>
                    <td>{refund.reason}</td>
                    <td>{refund.providerRefundReference || '-'}</td>
                    <td>{refund.failureCode || '-'}</td>
                  </tr>
                ))}
                {!detail.refunds.length && (
                  <tr>
                    <td colSpan={5}>بازپرداختی ثبت نشده است.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div className="admin-card">
          <b>پیگیری درگاه پرداخت</b>
          <p>
            وضعیت نهایی پرداخت و بازپرداخت پس از تأیید سرور از درگاه ثبت می‌شود. برای نتیجه نامشخص،
            ابتدا سوابق تلاش‌ها و عملیات تطبیق را بررسی کنید.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="payment-workspace">
      <div className="page-header">
        <div>
          <h1>پرداخت‌ها</h1>
          <p>وضعیت پرداخت سفارش‌ها و تلاش‌های درگاه.</p>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>سفارش</th>
              <th>وضعیت</th>
              <th>مبلغ</th>
              <th>ایجاد</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((payment) => (
              <tr key={payment.id}>
                <td>
                  <b>{payment.orderNumber}</b>
                </td>
                <td>
                  <StatusBadge status={payment.state} />
                </td>
                <td>{toman(payment.amountIrr)}</td>
                <td>{new Date(payment.createdAt).toLocaleString('fa-IR')}</td>
                <td>
                  <Link className="table-action" to={'/payments/' + payment.id}>
                    جزئیات
                  </Link>
                </td>
              </tr>
            ))}
            {!items.length && (
              <tr>
                <td colSpan={5}>
                  <div className="table-empty">پرداختی ثبت نشده است.</div>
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
