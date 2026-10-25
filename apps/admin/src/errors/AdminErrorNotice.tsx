import type { AdminErrorDetails } from './admin-errors.js';

export function AdminErrorNotice({ error, id }: { error: AdminErrorDetails | null; id?: string }) {
  if (!error) return null;

  return (
    <div id={id} className="admin-error-notice" role="alert" aria-atomic="true">
      <span className="admin-error-notice__icon" aria-hidden="true">
        !
      </span>
      <div className="admin-error-notice__content">
        <strong className="admin-error-notice__title">{error.title}</strong>
        <p>{error.message}</p>
        {error.nextStep && (
          <p className="admin-error-notice__action">
            <strong>راهکار: </strong>
            {error.nextStep}
          </p>
        )}
        {(error.requestId || error.code) && (
          <details className="admin-error-notice__diagnostics">
            <summary>اطلاعات پیگیری برای پشتیبانی</summary>
            {error.code && (
              <p>
                کد خطا: <code dir="ltr">{error.code}</code>
              </p>
            )}
            {error.requestId && (
              <p>
                شناسه پیگیری: <code dir="ltr">{error.requestId}</code>
              </p>
            )}
          </details>
        )}
      </div>
    </div>
  );
}
