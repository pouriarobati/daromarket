import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../api.js';
import { FeedbackNotice, type FeedbackTone } from '../FeedbackNotice.js';
import { AdminErrorNotice } from '../errors/AdminErrorNotice.js';
import { expandEditorDetails } from '../forms/expandEditorDetails.js';
import {
  adminErrorText,
  describeAdminError,
  type AdminErrorDetails,
} from '../errors/admin-errors.js';

export const operationReason = 'Admin merchandising maintenance';

export function errorMessage(error: unknown): string {
  return adminErrorText(error);
}

export function fieldText(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

export function nullablePercent(value: string): number | null {
  if (!value) return null;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > 100) throw new Error('Invalid percent');
  return number;
}

export function AdminForm({
  label,
  children,
  action,
  className,
  showTopSubmit = false,
}: {
  label: string;
  children: ReactNode;
  action: (data: FormData) => Promise<void>;
  className?: string;
  showTopSubmit?: boolean;
}) {
  const statusId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<FeedbackTone>('info');
  const [failure, setFailure] = useState<AdminErrorDetails | null>(null);

  useEffect(() => {
    if (!failure?.field) return;
    const control = formRef.current?.elements.namedItem(failure.field);
    if (control instanceof HTMLElement) {
      control.setAttribute('aria-invalid', 'true');
      control.setAttribute('data-admin-error-field', 'true');
      expandEditorDetails(control);
      control.focus();
    }
  }, [failure]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    for (const control of form.querySelectorAll('[data-admin-error-field]')) {
      control.removeAttribute('aria-invalid');
      control.removeAttribute('data-admin-error-field');
    }
    setBusy(true);
    setMessage('');
    setTone('info');
    setFailure(null);
    try {
      await action(new FormData(form));
      setTone('success');
      setMessage('تغییرات با موفقیت ذخیره شد.');
    } catch (error) {
      setTone('error');
      setFailure(describeAdminError(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      ref={formRef}
      className={className}
      onSubmit={(event) => void submit(event)}
      onInvalidCapture={(event) => {
        if (event.target instanceof HTMLElement) expandEditorDetails(event.target);
      }}
      aria-describedby={statusId}
      aria-busy={busy}
    >
      <fieldset disabled={busy}>
        <legend>{label}</legend>
        {showTopSubmit && (
          <div className="form-submit-top">
            <button type="submit" className="button button--primary">
              {busy ? 'در حال انجام…' : label}
            </button>
          </div>
        )}
        {children}
        <button type="submit" className="button button--primary">
          {busy ? 'در حال انجام…' : label}
        </button>
      </fieldset>
      <FeedbackNotice id={statusId} message={message} tone={tone} />
      <AdminErrorNotice id={statusId} error={failure} />
    </form>
  );
}

export function AdminInput({
  name,
  label,
  defaultValue,
  required = true,
  type = 'text',
  min,
  max,
}: {
  name: string;
  label: string;
  defaultValue?: string | number;
  required?: boolean;
  type?: string;
  min?: number;
  max?: number;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={defaultValue}
        required={required}
        min={min}
        max={max}
      />
    </label>
  );
}

export function SearchToolbar({
  placeholder,
  initialValue = '',
  onSearch,
  actions,
}: {
  placeholder: string;
  initialValue?: string;
  onSearch: (value: string) => Promise<void>;
  actions?: ReactNode;
}) {
  const [value, setValue] = useState(initialValue);
  const [busy, setBusy] = useState(false);
  useEffect(() => setValue(initialValue), [initialValue]);
  const [message, setMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await onSearch(value.trim());
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="list-toolbar">
      <form className="list-toolbar__search" role="search" onSubmit={(event) => void submit(event)}>
        <span className="list-toolbar__search-icon" aria-hidden="true">
          ⌕
        </span>
        <input
          type="search"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
        />
        <button type="submit" className="button" disabled={busy}>
          {busy ? 'در حال جستجو…' : 'جستجو'}
        </button>
      </form>
      <div className="list-toolbar__actions">
        {actions}
        <TableDensityControl />
      </div>
      <div className="list-toolbar__message">
        <FeedbackNotice message={message} tone="error" compact />
      </div>
    </div>
  );
}

type TableDensity = 'comfortable' | 'compact';
const tableDensityStorageKey = 'daromarket.admin.table-density';

function initialTableDensity(): TableDensity {
  if (typeof window === 'undefined') return 'comfortable';
  return window.localStorage.getItem(tableDensityStorageKey) === 'compact'
    ? 'compact'
    : 'comfortable';
}

export function TableDensityControl() {
  const [density, setDensity] = useState<TableDensity>(initialTableDensity);

  useEffect(() => {
    document.documentElement.dataset.tableDensity = density;
    window.localStorage.setItem(tableDensityStorageKey, density);
  }, [density]);

  return (
    <div className="table-density-control" role="group" aria-label="تراکم جدول">
      <button
        type="button"
        className={density === 'comfortable' ? 'is-active' : ''}
        aria-pressed={density === 'comfortable'}
        onClick={() => setDensity('comfortable')}
      >
        عادی
      </button>
      <button
        type="button"
        className={density === 'compact' ? 'is-active' : ''}
        aria-pressed={density === 'compact'}
        onClick={() => setDensity('compact')}
      >
        فشرده
      </button>
    </div>
  );
}

export function ListFilterToolbar({
  children,
  onApply,
  onClear,
  hasActiveFilters,
  actions,
}: {
  children: ReactNode;
  onApply: () => Promise<void>;
  onClear: () => Promise<void>;
  hasActiveFilters: boolean;
  actions?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="list-filter-toolbar"
      onSubmit={(event) => {
        event.preventDefault();
        void run(onApply);
      }}
      aria-busy={busy}
    >
      <div className="list-filter-toolbar__fields">{children}</div>
      <div className="list-filter-toolbar__actions">
        <button type="submit" className="button button--primary" disabled={busy}>
          {busy ? 'در حال اعمال…' : 'اعمال فیلتر'}
        </button>
        {hasActiveFilters && (
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => void run(onClear)}
          >
            پاک کردن فیلترها
          </button>
        )}
        {actions}
        <TableDensityControl />
      </div>
      <div className="list-filter-toolbar__message">
        <FeedbackNotice message={message} tone="error" compact />
      </div>
    </form>
  );
}

export function PaginationControls({
  page,
  canPrevious,
  canNext,
  onPrevious,
  onNext,
}: {
  page: number;
  canPrevious: boolean;
  canNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  return (
    <nav className="pagination" aria-label="صفحه‌بندی لیست">
      <button type="button" disabled={!canPrevious} onClick={onPrevious}>
        صفحه قبل
      </button>
      <span aria-current="page">صفحه {page.toLocaleString('fa-IR')}</span>
      <button type="button" disabled={!canNext} onClick={onNext}>
        صفحه بعد
      </button>
    </nav>
  );
}

export function AsyncActionButton({
  label,
  busyLabel = 'در حال انجام…',
  action,
  className = 'button',
  confirmText,
}: {
  label: string;
  busyLabel?: string;
  action: () => Promise<void>;
  className?: string;
  confirmText?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function run() {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setMessage('');
    try {
      await action();
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="async-action">
      <button type="button" className={className} disabled={busy} onClick={() => void run()}>
        {busy ? busyLabel : label}
      </button>
      <FeedbackNotice message={message} tone="error" compact />
    </span>
  );
}

const statusLabels: Record<string, string> = {
  captured: 'پرداخت قطعی',
  redirect_pending: 'در انتظار بازگشت از درگاه',
  created: 'ایجادشده',
  retired: 'متوقف‌شده',
  expired: 'پایان‌یافته',
  scheduled: 'زمان‌بندی‌شده',
  registered: 'ثبت‌شده در سرویس ارسال',
  not_required: 'بدون نیاز به ثبت بیرونی',
  active: 'فعال',
  inactive: 'غیرفعال',
  draft: 'پیش‌نویس',
  published: 'منتشرشده',
  unpublished: 'منتشرنشده',
  archived: 'آرشیوشده',
  disabled: 'غیرفعال',
  enabled: 'فعال',
  restricted: 'محدود',
  pending_review: 'در انتظار بررسی',
  approved: 'تأییدشده',
  rejected: 'ردشده',
  eligible: 'مجاز',
  ineligible: 'غیرمجاز',
  out_of_stock: 'ناموجود',
  pending: 'در انتظار تأیید',
  confirmed: 'تأییدشده',
  processing: 'در حال پردازش',
  shipped: 'ارسال‌شده',
  delivered: 'تحویل‌شده',
  cancelled: 'لغوشده',
  ready: 'آماده',
  failed: 'ناموفق',
  unpaid: 'پرداخت‌نشده',
  authorized: 'تأیید پرداخت',
  paid: 'پرداخت‌شده',
  refund_pending: 'در انتظار بازپرداخت',
  refunded: 'بازپرداخت‌شده',
  partially_refunded: 'بازپرداخت جزئی',
  unfulfilled: 'در انتظار ارسال',
  warning: 'هشدار',
  error: 'خطا',
  info: 'اطلاع',
  success: 'موفق',
  blocked: 'مسدود',
};

export function statusLabel(status: string) {
  if (status.startsWith('draft-')) {
    const revision = status.slice('draft-'.length);
    return 'پیش‌نویس ' + revision;
  }
  return statusLabels[status] ?? status.replaceAll('_', ' ');
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={'status-badge status-badge--' + status}>{statusLabel(status)}</span>;
}

export function AdminFileInput({
  name,
  label,
  accept,
  required = false,
  onFile,
}: {
  name: string;
  label: string;
  accept?: string;
  required?: boolean;
  onFile?: (file: File | undefined) => void;
}) {
  const [filename, setFilename] = useState('');
  return (
    <label className="file-picker">
      <span>{label}</span>
      <span className="file-picker__control">
        <input
          className="file-picker__input"
          type="file"
          name={name}
          accept={accept}
          required={required}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            setFilename(file?.name ?? '');
            onFile?.(file);
          }}
        />
        <span className="button file-picker__button" aria-hidden="true">
          انتخاب فایل
        </span>
        <span className="file-picker__name">{filename || 'فایلی انتخاب نشده'}</span>
      </span>
    </label>
  );
}

export async function uploadReadyMedia(
  file: File,
  purpose: 'product' | 'banner' = 'product',
): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10485760)
    throw new Error('Invalid image');
  const upload = await api.call('admin.media.authorize', {
    body: {
      filename: file.name,
      contentType: file.type as 'image/png' | 'image/jpeg' | 'image/webp',
      sizeBytes: file.size,
      purpose,
    },
  });
  const receipt = await api.upload(upload.uploadUrl, file);
  await api.call('admin.media.finalize', {
    params: { id: upload.assetId },
    body: { uploadIntentId: upload.uploadIntentId, ...receipt },
  });
  const deadline = Date.now() + 60000;
  do {
    const asset = await api.call('admin.media.get', { params: { id: upload.assetId } });
    if (asset.state === 'ready') return asset.id;
    if (asset.state === 'failed') throw new Error('Media processing failed');
    await new Promise((resolve) => setTimeout(resolve, 500));
  } while (Date.now() < deadline);
  throw new Error('Media processing pending');
}
