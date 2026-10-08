import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';
import { StatusBadge } from '../merchandising/AdminUi.js';

type S = components['schemas'];
type Item = { order: S['OrderAdmin']; shipment: S['ShipmentView'] };
type Filter = 'all' | S['ShipmentView']['status'];

export function ShipmentsAdmin() {
  const [items, setItems] = useState<Item[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [cursor, setCursor] = useState<string | undefined>();
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [history, setHistory] = useState<(string | undefined)[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function load(pageCursor?: string) {
    setLoading(true);
    setError('');
    try {
      const page = await api.call('admin.order.list', {
        query: { limit: 25, ...(pageCursor ? { cursor: pageCursor } : {}) },
      });
      const found = await Promise.all(
        page.items.map(async (order) => {
          try {
            const shipment = await api.call('admin.shipment.get', { params: { id: order.id } });
            return { order, shipment };
          } catch (failure) {
            if (failure instanceof CommerceError && failure.code === 'ResourceNotFound')
              return null;
            throw failure;
          }
        }),
      );
      setItems(found.filter((row): row is Item => row !== null));
      setNextCursor(page.pageInfo.nextCursor);
      setCursor(pageCursor);
    } catch {
      setError('دریافت ارسال‌ها انجام نشد. مجوز دسترسی و اتصال سرور را بررسی کنید.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const displayed = items.filter(
    ({ order, shipment }) =>
      (filter === 'all' || shipment.status === filter) &&
      (!search.trim() ||
        [order.orderNumber, shipment.trackingCode ?? '', shipment.providerOrderId ?? ''].some(
          (value) => value.toLowerCase().includes(search.trim().toLowerCase()),
        )),
  );

  return (
    <div className="shipping-admin">
      <div className="page-header">
        <div>
          <h1>ارسال‌ها</h1>
          <p>مرسوله‌های ثبت‌شده، وضعیت Tapin و مسیر دسترسی به جزئیات سفارش.</p>
        </div>
        <button
          type="button"
          className="button-secondary"
          onClick={() => void load(cursor)}
          disabled={loading}
        >
          به‌روزرسانی
        </button>
      </div>
      <p>
        این فهرست در نسخه اولیه، مرسوله‌های سفارش‌های صفحه جاری را نمایش می‌دهد. جستجو و فیلتر
        سراسری در API اختصاصی تکمیل خواهد شد.
      </p>
      <div className="admin-card">
        <div className="admin-toolbar">
          <input
            aria-label="جستجو در صفحه جاری"
            placeholder="شماره سفارش یا کد رهگیری"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select
            aria-label="وضعیت ارسال"
            value={filter}
            onChange={(event) => setFilter(event.target.value as Filter)}
          >
            <option value="all">همه وضعیت‌ها</option>
            {(['pending', 'ready', 'shipped', 'delivered', 'failed', 'cancelled'] as const).map(
              (value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ),
            )}
          </select>
        </div>
        {error && <p role="alert">{error}</p>}
        {loading && <p role="status">در حال دریافت ارسال‌ها…</p>}
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>سفارش</th>
                <th>روش ارسال</th>
                <th>وضعیت</th>
                <th>ثبت در سرویس</th>
                <th>کد رهگیری</th>
                <th>سرویس</th>
                <th>جزئیات</th>
              </tr>
            </thead>
            <tbody>
              {displayed.map(({ order, shipment }) => (
                <tr key={shipment.id}>
                  <td>{order.orderNumber}</td>
                  <td>{shipment.methodName}</td>
                  <td>
                    <StatusBadge status={shipment.status} />
                  </td>
                  <td>{shipment.registrationState}</td>
                  <td>
                    <bdi dir="ltr">{shipment.trackingCode || 'صادر نشده'}</bdi>
                  </td>
                  <td>{shipment.providerCode || 'داخلی'}</td>
                  <td>
                    <Link to={'/orders/' + order.id} className="table-action">
                      جزئیات
                    </Link>
                  </td>
                </tr>
              ))}
              {!loading && displayed.length === 0 && (
                <tr>
                  <td colSpan={7}>مرسوله‌ای در این صفحه یافت نشد.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="admin-pagination">
          <button
            type="button"
            disabled={!history.length || loading}
            onClick={() => {
              const previous = history.at(-1);
              setHistory(history.slice(0, -1));
              void load(previous);
            }}
          >
            صفحه قبل
          </button>
          <button
            type="button"
            disabled={!nextCursor || loading}
            onClick={() => {
              setHistory([...history, cursor]);
              void load(nextCursor!);
            }}
          >
            صفحه بعد
          </button>
        </div>
      </div>
    </div>
  );
}
