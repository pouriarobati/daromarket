import { useEffect } from 'react';
import './AdminWeightWarningToast.css';

export function AdminWeightWarningToast({
  message,
  onClose,
}: {
  message: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(onClose, 7000);
    return () => window.clearTimeout(timer);
  }, [onClose]);

  return (
    <aside
      className="admin-weight-warning-toast"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <span className="admin-weight-warning-toast__icon" aria-hidden="true">
        !
      </span>
      <span className="admin-weight-warning-toast__message">{message}</span>
      <button
        type="button"
        className="admin-weight-warning-toast__close"
        aria-label="بستن هشدار وزن"
        onClick={onClose}
      >
        ×
      </button>
    </aside>
  );
}
