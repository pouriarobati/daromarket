import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from './api.js';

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
