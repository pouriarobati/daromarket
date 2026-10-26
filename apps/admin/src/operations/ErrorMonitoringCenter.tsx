import { useCallback, useEffect, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { adminErrorText } from '../errors/admin-errors.js';

type Report = components['schemas']['ErrorMonitorReport'];
type Source = 'all' | 'api' | 'storefront' | 'admin';
const fa = new Intl.NumberFormat('fa-IR');
const sourceLabels: Record<Exclude<Source, 'all'>, string> = {
  api: 'Backend / API',
  storefront: 'فروشگاه',
  admin: 'پنل ادمین',
};
function time(value: string) {
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' }).format(
    new Date(value),
  );
}
export function ErrorMonitoringCenter() {
  const [data, setData] = useState<Report>();
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const [source, setSource] = useState<Source>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async (windowDays: 1 | 7 | 30, nextSource: Source) => {
    setLoading(true);
    setError('');
    try {
      const result = await api.call('admin.errors.report', {
        query: { days: windowDays, source: nextSource },
      });
      setData(result);
    } catch (failure) {
      setError('دریافت خطاها: ' + adminErrorText(failure));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load(7, 'all');
  }, [load]);
  return (
    <div className="admin-center">
      <div className="page-header">
        <div>
          <h1>مرکز پایش خطاها</h1>
          <p>
            گزارش واقعی خطاهای سرور و مرورگر با شناسهٔ پیگیری؛ بدون ذخیرهٔ اطلاعات شخصی و متن خطا.
          </p>
        </div>
      </div>
      <div className="admin-card">
        <div className="inline-controls">
          <label>
            بازه
            <select
              value={days}
              onChange={(e) => {
                const next = Number(e.target.value) as 1 | 7 | 30;
                setDays(next);
                void load(next, source);
              }}
            >
              <option value={1}>۲۴ ساعت</option>
              <option value={7}>۷ روز</option>
              <option value={30}>۳۰ روز</option>
            </select>
          </label>
          <label>
            منبع
            <select
              value={source}
              onChange={(e) => {
                const next = e.target.value as Source;
                setSource(next);
                void load(days, next);
              }}
            >
              <option value="all">همه</option>
              <option value="api">Backend / API</option>
              <option value="storefront">فروشگاه</option>
              <option value="admin">پنل ادمین</option>
            </select>
          </label>
          <button type="button" disabled={loading} onClick={() => void load(days, source)}>
            {loading ? 'در حال دریافت…' : 'به‌روزرسانی'}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {data && (
          <>
            <div className="metric-grid">
              <div>
                <span>رویدادهای خطا</span>
                <b>{fa.format(data.total)}</b>
              </div>
              <div>
                <span>پاسخ‌های ۵۰۰ به بالا</span>
                <b>{fa.format(data.serverFailures)}</b>
              </div>
              <div>
                <span>خطاهای مرتبط با خرید و ارسال</span>
                <b>{fa.format(data.checkoutRelated)}</b>
              </div>
            </div>
            <p className="muted">
              هر ردیف یک گروه خطای مشابه است. تعدادها وقوع خطا را نشان می‌دهند، نه تعداد کاربران
              یکتا.
            </p>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>منبع / کد</th>
                    <th>صفحه یا مرحله</th>
                    <th>نسخه / دستگاه</th>
                    <th>تکرار</th>
                    <th>اولین / آخرین رخداد</th>
                    <th>شناسه پیگیری</th>
                  </tr>
                </thead>
                <tbody>
                  {data.issues.map((item) => (
                    <tr key={item.fingerprint}>
                      <td>
                        <strong>{sourceLabels[item.source]}</strong>
                        <small>
                          {item.code} {item.httpStatus ?? ''}
                        </small>
                      </td>
                      <td>
                        {item.routeClass}
                        <small>{item.category}</small>
                      </td>
                      <td>
                        <code>{item.release}</code>
                        <small>{item.deviceClass ?? '—'}</small>
                      </td>
                      <td>{fa.format(item.occurrences)}</td>
                      <td>
                        {time(item.firstSeen)}
                        <small>{time(item.lastSeen)}</small>
                      </td>
                      <td>
                        <code>{item.sampleRequestId ?? '—'}</code>
                      </td>
                    </tr>
                  ))}
                  {!data.issues.length && (
                    <tr>
                      <td colSpan={6}>در این بازه خطایی ثبت نشده است.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
