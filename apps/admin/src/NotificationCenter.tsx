import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from './api.js';

type S = components['schemas'];

function errorText(error: unknown) {
  if (error instanceof CommerceError && error.code === 'ResourceNotFound')
    return 'اعلان موردنظر پیدا نشد.';
  return 'دریافت اعلان‌ها انجام نشد.';
}

export function NotificationCenter() {
  const [items, setItems] = useState<S['AdminNotification'][]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [includeRead, setIncludeRead] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    const result = await api.call('admin.notification.list', {
      query: { includeRead: includeRead ? 'true' : 'false', limit: 100 },
    });
    setItems(result.items);
    setUnreadCount(result.unreadCount);
  }

  useEffect(() => {
    void load().catch((failure) => setError(errorText(failure)));
  }, [includeRead]);

  async function update(id: string, state: 'read' | 'dismissed') {
    setError('');
    try {
      await api.call('admin.notification.state', { params: { id }, body: { state } });
      await load();
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  return (
    <div className="notification-center">
      <div className="page-header">
        <div>
          <h1>Admin Notification Center</h1>
          <p>هشدارها و رویدادهای عملیاتی مرتبط با پنل مدیریت.</p>
        </div>
        <div className="notification-center__counter">
          <b>{new Intl.NumberFormat('fa-IR').format(unreadCount)}</b>
          <span>خوانده‌نشده</span>
        </div>
      </div>

      {error && <p role="alert">{error}</p>}

      <label className="toggle-control">
        <input
          type="checkbox"
          checked={includeRead}
          onChange={(event) => setIncludeRead(event.target.checked)}
        />
        نمایش اعلان‌های خوانده‌شده
      </label>

      <div className="notification-list">
        {items.map((item) => (
          <article
            key={item.id}
            className={
              item.readAt
                ? 'notification-card notification-card--read'
                : 'notification-card notification-card--unread'
            }
          >
            <div>
              <span className={'notification-severity notification-severity--' + item.severity}>
                {item.severity}
              </span>
              <h2>{item.title}</h2>
              <p>{item.body}</p>
              <small>{new Date(item.createdAt).toLocaleString('fa-IR')}</small>
            </div>
            <div className="inline-controls">
              {!item.readAt && (
                <button type="button" onClick={() => void update(item.id, 'read')}>
                  خواندم
                </button>
              )}
              <button type="button" onClick={() => void update(item.id, 'dismissed')}>
                بستن
              </button>
            </div>
          </article>
        ))}
        {!items.length && (
          <div className="empty-state">
            <b>اعلان فعالی وجود ندارد</b>
            <span>هشدارهای عملیاتی جدید در این بخش نمایش داده می‌شوند.</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function NotificationBell() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    void api
      .call('admin.notification.list', { query: { includeRead: 'false', limit: 1 } })
      .then((result) => setCount(result.unreadCount))
      .catch(() => setCount(0));
  }, []);
  return (
    <Link
      className="admin-topbar__icon-button notification-bell"
      to="/notifications"
      aria-label="اعلان‌ها"
    >
      <span aria-hidden="true">◉</span>
      {count > 0 && <small>{count > 99 ? '99+' : count}</small>}
    </Link>
  );
}
