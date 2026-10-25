import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from './api.js';
import { adminErrorText } from './errors/admin-errors.js';
import { PaginationControls, statusLabel } from './merchandising/AdminUi.js';

type S = components['schemas'];

function errorText(error: unknown): string {
  if (error instanceof CommerceError && error.code === 'ResourceNotFound')
    return 'اعلان موردنظر پیدا نشد. به فهرست اعلان‌ها برگردید و صفحه را تازه کنید.';
  return adminErrorText(error);
}

export function NotificationCenter() {
  const [items, setItems] = useState<S['AdminNotification'][]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [includeRead, setIncludeRead] = useState(true);
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([]);
  const [page, setPage] = useState(1);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState('');

  async function load(
    nextStart: string | undefined = undefined,
    nextPage = 1,
    history: (string | undefined)[] = [],
  ) {
    const result = await api.call('admin.notification.list', {
      query: {
        includeRead: includeRead ? 'true' : 'false',
        limit: 25,
        ...(nextStart ? { cursor: nextStart } : {}),
      },
    });
    setItems(result.items);
    setUnreadCount(result.unreadCount);
    setCursor(nextStart);
    setCursorHistory(history);
    setPage(nextPage);
    setNextCursor(result.pageInfo.nextCursor);
  }

  async function nextPage() {
    if (!nextCursor) return;
    await load(nextCursor, page + 1, [...cursorHistory, cursor]);
  }

  async function previousPage() {
    if (!cursorHistory.length) return;
    const history = [...cursorHistory];
    const previousCursor = history.pop();
    await load(previousCursor, page - 1, history);
  }

  useEffect(() => {
    void load(undefined, 1, []).catch((failure) => setError(errorText(failure)));
  }, [includeRead]);

  async function update(id: string, state: 'read' | 'dismissed') {
    setError('');
    try {
      await api.call('admin.notification.state', { params: { id }, body: { state } });
      await load(cursor, page, cursorHistory);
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
                {statusLabel(item.severity)}
              </span>
              <h2>{item.title}</h2>
              <p>{item.body}</p>
              <small>{new Date(item.createdAt).toLocaleString('fa-IR')}</small>
            </div>
            <div className="inline-controls">
              {item.resourceType === 'Order' && item.resourceId && (
                <Link to={'/orders/' + item.resourceId}>رسیدگی به سفارش مرتبط</Link>
              )}
              {!item.resourceId && item.severity === 'error' && (
                <Link to="/operations/jobs">بررسی عملیات پس‌زمینه</Link>
              )}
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
