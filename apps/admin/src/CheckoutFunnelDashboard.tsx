import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { components } from '@daromarket/api-client';
import { api } from './api.js';
import { adminErrorText } from './errors/admin-errors.js';

type S = components['schemas'];
type StageName = S['CheckoutFunnelStageName'];

const number = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });
const labels: Record<StageName, string> = {
  cart: 'سبد خرید',
  recipient: 'اطلاعات دریافت‌کننده',
  shipping: 'ورود به مرحله ارسال',
  review: 'مرور نهایی سفارش',
  order_created: 'سفارش ایجادشده',
  payment_initiated: 'پرداخت آغازشده',
  paid: 'پرداخت موفق',
};

function reachSessions(report: S['CheckoutFunnelReport'], stage: StageName): number {
  if (stage === 'cart') return report.reach.cartSessions;
  if (stage === 'recipient') return report.reach.recipientSessions;
  if (stage === 'shipping') return report.reach.shippingSessions;
  if (stage === 'review') return report.reach.reviewSessions;
  if (stage === 'order_created') return report.reach.orderCreatedSessions;
  if (stage === 'payment_initiated') return report.reach.paymentInitiatedSessions;
  return report.reach.paidSessions;
}

export function CheckoutFunnelDashboard() {
  const [data, setData] = useState<S['CheckoutFunnelReport']>();
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (nextDays: 1 | 7 | 30) => {
    setBusy(true);
    setError('');
    try {
      setData(await api.call('admin.reporting.checkoutFunnel', { query: { days: nextDays } }));
    } catch (failure) {
      setError('دریافت فانل Checkout: ' + adminErrorText(failure));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load(7);
  }, [load]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void load(days);
  }

  return (
    <section className="panel-card" aria-labelledby="checkout-funnel-title">
      <div className="panel-card__heading">
        <div>
          <h2 id="checkout-funnel-title">Checkout Funnel</h2>
          <p>
            Conversion و Drop-off بر اساس Sessionهای dedupe‌شده؛ نتیجه پرداخت از Order/Payment
            authoritative خوانده می‌شود.
          </p>
        </div>
      </div>

      <form className="search-toolbar" onSubmit={submit}>
        <label>
          بازه
          <select
            value={days}
            onChange={(event) => setDays(Number(event.target.value) as 1 | 7 | 30)}
          >
            <option value={1}>۱ روز</option>
            <option value={7}>۷ روز</option>
            <option value={30}>۳۰ روز</option>
          </select>
        </label>
        <button type="submit" disabled={busy}>
          {busy ? 'در حال دریافت…' : 'اعمال بازه'}
        </button>
      </form>

      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">در حال دریافت فانل Checkout…</p>}

      {data && (
        <>
          <p className="muted">
            تعریف گزارش: {data.definitionVersion} · Reach خام مستقل از ترتیب است؛ ستون Session فقط
            cohort ترتیبی معتبر را نشان می‌دهد.
          </p>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>مرحله</th>
                  <th>Reach خام</th>
                  <th>Session ترتیبی</th>
                  <th>Conversion از مرحله قبل</th>
                  <th>Conversion از Cart</th>
                  <th>Drop-off</th>
                </tr>
              </thead>
              <tbody>
                {data.stages.map((stage) => (
                  <tr key={stage.stage}>
                    <td>{labels[stage.stage]}</td>
                    <td>{number.format(reachSessions(data, stage.stage))}</td>
                    <td>{number.format(stage.sessions)}</td>
                    <td>{number.format(stage.conversionFromPreviousPct)}٪</td>
                    <td>{number.format(stage.conversionFromStartPct)}٪</td>
                    <td>{number.format(stage.dropoffFromPrevious)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <dl className="compact-stats">
            <div>
              <dt>Order ایجادشده</dt>
              <dd>{number.format(data.outcomes.orderCreatedSessions)}</dd>
            </div>
            <div>
              <dt>Payment initiation</dt>
              <dd>{number.format(data.outcomes.paymentInitiatedSessions)}</dd>
            </div>
            <div>
              <dt>Paid</dt>
              <dd>{number.format(data.outcomes.paidSessions)}</dd>
            </div>
            <div>
              <dt>Payment failed</dt>
              <dd>{number.format(data.outcomes.failedSessions)}</dd>
            </div>
            <div>
              <dt>Cancelled</dt>
              <dd>{number.format(data.outcomes.cancelledSessions)}</dd>
            </div>
            <div>
              <dt>Open / unpaid</dt>
              <dd>{number.format(data.outcomes.openSessions)}</dd>
            </div>
          </dl>
        </>
      )}
    </section>
  );
}
