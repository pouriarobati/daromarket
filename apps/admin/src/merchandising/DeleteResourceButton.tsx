import { useEffect, useId, useRef, useState } from 'react';
import { AdminErrorNotice } from '../errors/AdminErrorNotice.js';
import { describeAdminError, type AdminErrorDetails } from '../errors/admin-errors.js';

export function DeleteResourceButton({
  name,
  onDelete,
}: {
  name: string;
  onDelete: () => Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<AdminErrorDetails | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  async function performDelete() {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await onDelete();
      setOpen(false);
    } catch (error) {
      setFailure(describeAdminError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="button button--danger"
        onClick={() => {
          setFailure(null);
          setOpen(true);
        }}
      >
        حذف دائمی
      </button>
      <dialog
        ref={dialogRef}
        className="admin-delete-dialog"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClose={() => setOpen(false)}
        onCancel={(event) => {
          if (busy) event.preventDefault();
          else setOpen(false);
        }}
      >
        <div className="admin-delete-dialog__icon" aria-hidden="true">
          !
        </div>
        <h2 id={titleId}>حذف دائمی «{name}»؟</h2>
        <p id={descriptionId}>
          با تأیید، این مورد و روابط قابل‌حذف آن از دیتابیس اصلی پاک می‌شوند و قابل بازیابی از پنل
          نخواهند بود. تصویر اختصاصیِ بدون استفاده در سایر بخش‌ها نیز وارد فرایند حذف از فضای
          ذخیره‌سازی می‌شود.
        </p>
        <p className="muted">
          اگر این مورد هنوز در صفحه اصلی منتشرشده یا به محتوای فعال دیگری متصل باشد، برای جلوگیری از
          خرابی سایت ابتدا باید آن وابستگی را اصلاح کنید.
        </p>
        <AdminErrorNotice error={failure} />
        <div className="admin-delete-dialog__actions">
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => setOpen(false)}
            autoFocus
          >
            انصراف
          </button>
          <button
            type="button"
            className="button button--danger"
            disabled={busy}
            onClick={() => void performDelete()}
          >
            {busy ? 'در حال حذف…' : 'بله، حذف دائمی'}
          </button>
        </div>
      </dialog>
    </>
  );
}
