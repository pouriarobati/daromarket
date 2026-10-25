import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { adminErrorText } from '../errors/admin-errors.js';
import { StatusBadge } from '../merchandising/AdminUi.js';

type S = components['schemas'];
type Issue = S['ReconciliationIssue'];
type Severity = S['ReconciliationSeverity'];

const issueLabels: Record<S['ReconciliationIssueCode'], string> = {
  stale_held_reservation: 'رزرو منقضی‌شده هنوز Held است',
  order_reservation_mismatch: 'Order و Reservation به یکدیگر اشاره نمی‌کنند',
  paid_reservation_not_committed: 'سفارش Paid است ولی Reservation نهایی نشده',
  unpaid_committed_reservation: 'Reservation نهایی شده ولی Order پرداخت‌شده نیست',
  payment_order_state_mismatch: 'Payment state و Order payment status ناسازگارند',
  payment_amount_mismatch: 'مبلغ Payment با مبلغ نهایی Order متفاوت است',
  captured_attempt_payment_mismatch: 'Attempt captured است ولی Payment captured/refunded نیست',
  inventory_reserved_balance_mismatch: 'Reserved موجودی با Reservationهای Held برابر نیست',
};

const severityLabels: Record<Severity, string> = {
  warning: 'Warning',
  error: 'Error',
  critical: 'Critical',
};

function irr(value: string | null): string {
  if (value === null) return '—';
  return new Intl.NumberFormat('fa-IR').format(BigInt(value) / 10n) + ' تومان';
}

export function ReconciliationDashboard({ capabilities }: { capabilities: string[] }) {
  const [data, setData] = useState<S['ReconciliationReport']>();
  const [severity, setSeverity] = useState<'all' | Severity>('all');
  const [code, setCode] = useState<'all' | S['ReconciliationIssueCode']>('all');
  const [busyReservation, setBusyReservation] = useState<string>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const canExpire = capabilities.includes('inventory.adjust');

  const load = useCallback(async () => {
    setError('');
    setData(await api.call('admin.operations.reconciliation'));
  }, []);

  useEffect(() => {
    void load().catch((failure) =>
      setError('دریافت گزارش تطبیق وضعیت سفارش‌ها: ' + adminErrorText(failure)),
    );
  }, [load]);

  const visible = useMemo(
    () =>
      (data?.items ?? []).filter(
        (item) =>
          (severity === 'all' || item.severity === severity) &&
          (code === 'all' || item.code === code),
      ),
    [data, severity, code],
  );

  async function expire(issue: Issue) {
    if (!issue.reservationId || issue.repairAction !== 'expire_reservation') return;
    setBusyReservation(issue.reservationId);
    setError('');
    setMessage('');
    try {
      await api.call('admin.operations.reconciliation.expireReservation', {
        params: { id: issue.reservationId },
      });
      setMessage('درخواست تطبیق وضعیت رزرو انجام شد.');
      try {
        await load();
        setMessage('رزرو منقضی‌شده تطبیق داده شد و گزارش به‌روزرسانی شد.');
      } catch (failure) {
        setError(
          'رزرو تطبیق داده شد، اما دریافت گزارش جدید ناموفق بود: ' + adminErrorText(failure),
        );
      }
    } catch (failure) {
      setError('تطبیق وضعیت رزرو: ' + adminErrorText(failure));
    } finally {
      setBusyReservation(undefined);
    }
  }

  if (!data && !error) return <p role="status">در حال بررسی Order / Payment / Inventory…</p>;

  return (
    <div className="operation-workspace">
      <div className="page-header">
        <div>
          <p className="breadcrumb">عملیات / Reconciliation</p>
          <h1>Payment / Order / Inventory Reconciliation</h1>
          <p>
            تشخیص divergence فقط از stateهای authoritative. هیچ اصلاح مالی یا provider state به‌صورت
            خودکار انجام نمی‌شود.
          </p>
        </div>
        <button type="button" onClick={() => void load()} disabled={!data}>
          تازه‌سازی
        </button>
      </div>

      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      {data && (
        <>
          <div className="metric-grid">
            <div>
              <span>کل Exception</span>
              <b>{new Intl.NumberFormat('fa-IR').format(data.total)}</b>
            </div>
            <div>
              <span>Critical</span>
              <b>{new Intl.NumberFormat('fa-IR').format(data.critical)}</b>
            </div>
            <div>
              <span>Error</span>
              <b>{new Intl.NumberFormat('fa-IR').format(data.error)}</b>
            </div>
            <div>
              <span>Warning</span>
              <b>{new Intl.NumberFormat('fa-IR').format(data.warning)}</b>
            </div>
          </div>

          <section className="admin-card">
            <div className="inline-controls">
              <label>
                Severity
                <select
                  value={severity}
                  onChange={(event) => setSeverity(event.target.value as 'all' | Severity)}
                >
                  <option value="all">همه</option>
                  <option value="critical">Critical</option>
                  <option value="error">Error</option>
                  <option value="warning">Warning</option>
                </select>
              </label>
              <label>
                Issue
                <select
                  value={code}
                  onChange={(event) =>
                    setCode(event.target.value as 'all' | S['ReconciliationIssueCode'])
                  }
                >
                  <option value="all">همه</option>
                  {data.counts.map((entry) => (
                    <option key={entry.code} value={entry.code}>
                      {issueLabels[entry.code]} ({entry.count})
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Exception</th>
                  <th>Order / Payment</th>
                  <th>Reservation / Inventory</th>
                  <th>Observed state</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((item, index) => (
                  <tr
                    key={
                      item.code +
                      ':' +
                      (item.orderId ?? item.inventoryAccountId ?? item.reservationId ?? index)
                    }
                  >
                    <td>
                      <StatusBadge status={severityLabels[item.severity]} />
                    </td>
                    <td>
                      <b>{issueLabels[item.code]}</b>
                      <small className="muted">
                        {' '}
                        · {new Date(item.detectedAt).toLocaleString('fa-IR')}
                      </small>
                    </td>
                    <td>
                      {item.orderId ? (
                        <>
                          <Link to={'/orders/' + item.orderId}>
                            {item.orderNumber || 'مشاهده سفارش'}
                          </Link>
                          {item.paymentId && (
                            <>
                              {' · '}
                              <Link to={'/payments/' + item.paymentId}>Payment</Link>
                            </>
                          )}
                        </>
                      ) : (
                        '—'
                      )}
                      {item.orderTotalIrr !== null &&
                        item.paymentAmountIrr !== null &&
                        item.orderTotalIrr !== item.paymentAmountIrr && (
                          <div className="muted">
                            Order {irr(item.orderTotalIrr)} / Payment {irr(item.paymentAmountIrr)}
                          </div>
                        )}
                    </td>
                    <td>
                      {item.reservationId ? <code>{item.reservationId}</code> : '—'}
                      {item.inventoryAccountId && (
                        <div>
                          <Link to="/inventory/ledger">Inventory Ledger</Link>
                          <br />
                          <code>{item.inventoryAccountId}</code>
                        </div>
                      )}
                      {item.reservedQuantity !== null && (
                        <div className="muted">
                          reserved {item.reservedQuantity} / expected{' '}
                          {item.expectedReservedQuantity}
                        </div>
                      )}
                    </td>
                    <td>
                      <div>
                        Order payment: {item.orderPaymentStatus ?? '—'}
                        <br />
                        Payment: {item.paymentState ?? '—'}
                        <br />
                        Reservation: {item.reservationState ?? '—'}
                      </div>
                    </td>
                    <td>
                      {item.repairAction === 'expire_reservation' && item.reservationId ? (
                        canExpire ? (
                          <button
                            type="button"
                            disabled={busyReservation === item.reservationId}
                            onClick={() => void expire(item)}
                          >
                            {busyReservation === item.reservationId
                              ? 'در حال Reconcile…'
                              : 'Expire reservation'}
                          </button>
                        ) : (
                          <span className="muted">نیازمند inventory.adjust</span>
                        )
                      ) : (
                        <span className="muted">بررسی دستی authoritative state</span>
                      )}
                    </td>
                  </tr>
                ))}
                {!visible.length && (
                  <tr>
                    <td colSpan={6}>
                      <div className="table-empty">برای فیلتر فعلی Exceptionی وجود ندارد.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
