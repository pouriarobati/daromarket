import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { components } from '@daromarket/api-client';
import { api } from './api.js';
import { adminErrorText } from './errors/admin-errors.js';

type S = components['schemas'];
type RouteClass = S['StorefrontRumRouteClass'];
type DeviceClass = S['StorefrontRumDeviceClass'];
type Metric = S['StorefrontRumMetric'];

const formatNumber = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 });
const metricLabels: Record<Metric, string> = {
  lcp: 'LCP',
  inp: 'INP',
  cls: 'CLS',
  nav_ttfb: 'Navigation TTFB',
  nav_dom_interactive: 'DOM Interactive',
  nav_load_complete: 'Load Complete',
};

function metricValue(metric: Metric, value: number | null): string {
  if (value === null) return '—';
  if (metric === 'cls')
    return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 4 }).format(value);
  return formatNumber.format(value) + ' ms';
}

export function RumDashboard() {
  const [data, setData] = useState<S['RumReport']>();
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const [routeClass, setRouteClass] = useState<'all' | RouteClass>('all');
  const [deviceClass, setDeviceClass] = useState<'all' | DeviceClass>('all');
  const [release, setRelease] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(
    async (
      nextDays: 1 | 7 | 30,
      nextRouteClass: 'all' | RouteClass,
      nextDeviceClass: 'all' | DeviceClass,
      nextRelease: string,
    ) => {
      setBusy(true);
      setError('');
      try {
        const result = await api.call('admin.reporting.rum', {
          query: {
            days: nextDays,
            routeClass: nextRouteClass,
            deviceClass: nextDeviceClass,
            ...(nextRelease ? { release: nextRelease } : {}),
          },
        });
        setData(result);
      } catch (failure) {
        setError('دریافت داده‌های RUM: ' + adminErrorText(failure));
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load(7, 'all', 'all', '');
  }, [load]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void load(days, routeClass, deviceClass, release);
  }

  return (
    <section className="panel-card" aria-labelledby="rum-title">
      <div className="panel-card__heading">
        <div>
          <h2 id="rum-title">Real User Monitoring</h2>
          <p>
            Core Web Vitals و Navigation Timing واقعی، فقط با ابعاد محدود Route class، Device class
            و Release.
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
        <label>
          Route class
          <select
            value={routeClass}
            onChange={(event) => setRouteClass(event.target.value as 'all' | RouteClass)}
          >
            <option value="all">همه</option>
            <option value="home">Home</option>
            <option value="category">Category</option>
            <option value="brand">Brand</option>
            <option value="product">Product</option>
            <option value="search">Search</option>
            <option value="collection">Collection</option>
            <option value="cart">Cart</option>
            <option value="checkout">Checkout</option>
            <option value="account">Account</option>
            <option value="login">Login</option>
            <option value="content">Content</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label>
          Device
          <select
            value={deviceClass}
            onChange={(event) => setDeviceClass(event.target.value as 'all' | DeviceClass)}
          >
            <option value="all">همه</option>
            <option value="mobile">Mobile</option>
            <option value="tablet">Tablet</option>
            <option value="desktop">Desktop</option>
          </select>
        </label>
        <label>
          Release
          <select value={release} onChange={(event) => setRelease(event.target.value)}>
            <option value="">همه Releaseها</option>
            {data?.releases.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={busy}>
          {busy ? 'در حال دریافت…' : 'اعمال فیلتر'}
        </button>
      </form>

      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">در حال دریافت داده‌های RUM…</p>}
      {data && (
        <>
          <div className="metric-grid">
            {data.metrics.map((item) => (
              <article className="metric-card" key={item.metric}>
                <p>{metricLabels[item.metric]}</p>
                <strong>{metricValue(item.metric, item.p75)}</strong>
                <small>
                  p75 · {formatNumber.format(item.sampleCount)} نمونه
                  {item.goodRatePct === null
                    ? ''
                    : ' · ' + formatNumber.format(item.goodRatePct) + '٪ Good'}
                </small>
              </article>
            ))}
          </div>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Route</th>
                  <th>Device</th>
                  <th>Release</th>
                  <th>LCP samples</th>
                  <th>LCP p75</th>
                  <th>INP p75</th>
                  <th>CLS p75</th>
                </tr>
              </thead>
              <tbody>
                {data.breakdown.map((row) => (
                  <tr key={row.routeClass + ':' + row.deviceClass + ':' + row.release}>
                    <td>{row.routeClass}</td>
                    <td>{row.deviceClass}</td>
                    <td>
                      <code>{row.release}</code>
                    </td>
                    <td>{formatNumber.format(row.lcpSamples)}</td>
                    <td>{metricValue('lcp', row.lcpP75)}</td>
                    <td>{metricValue('inp', row.inpP75)}</td>
                    <td>{metricValue('cls', row.clsP75)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.breakdown.length === 0 && (
            <p className="muted">برای فیلتر فعلی هنوز نمونه RUM ثبت نشده است.</p>
          )}
        </>
      )}
    </section>
  );
}
