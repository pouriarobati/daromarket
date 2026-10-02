import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { CommerceError } from '@daromarket/api-client';
import { FeedbackNotice, type FeedbackTone } from '../FeedbackNotice.js';
export function ActionForm({
  label,
  children,
  action,
  className,
}: {
  label: string;
  children: ReactNode;
  action: (data: FormData) => Promise<void>;
  className?: string;
}) {
  const statusId = useId();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [tone, setTone] = useState<FeedbackTone>('info');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    setTone('info');
    try {
      await action(data);
      setTone('success');
      setMessage('تغییرات با موفقیت ذخیره شد.');
    } catch (e) {
      setTone('error');
      setMessage(
        e instanceof CommerceError ? errorText(e) : 'ارتباط برقرار نشد؛ دوباره تلاش کنید.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className={className}
      onSubmit={(e) => void submit(e)}
      aria-label={label}
      aria-describedby={statusId}
      aria-busy={busy}
    >
      <fieldset disabled={busy}>
        <legend>{label}</legend>
        {children}
        <button type="submit">{busy ? 'در حال انجام…' : label}</button>
      </fieldset>
      <FeedbackNotice id={statusId} message={message} tone={tone} />
    </form>
  );
}
export function errorText(error: CommerceError) {
  const reasonCode = typeof error.meta['reasonCode'] === 'string' ? error.meta['reasonCode'] : '';
  const reasonMessage = (
    {
      CategoryParentInactive:
        'ابتدا کتگوری والد را بازیابی کنید؛ ساب‌کتگوری زیر والد آرشیوشده قابل فعال‌سازی نیست.',
      CategoryReferenced: 'این کتگوری هنوز به محصول، کالکشن یا محتوای صفحه اصلی متصل است.',
      CategorySubtreeNotArchived: 'برای حذف، ابتدا تمام ساب‌کتگوری‌های زیرمجموعه باید آرشیو باشند.',
      CategoryRouteHistoryPreserved:
        'این کتگوری سابقه URL یا Search دارد و برای حفظ تاریخچه قابل حذف دائمی نیست.',
      RoleCodeExists: 'این کد Role قبلاً ثبت شده است.',
      RoleStillAssigned: 'این Role هنوز به Staff فعال تخصیص داده شده است.',
      LastAccessAdminRequired:
        'این تغییر آخرین مدیر دارای دسترسی مدیریت کاربران و نقش‌ها را حذف می‌کند.',
    } as Record<string, string>
  )[reasonCode];
  if (reasonMessage) return reasonMessage;
  return (
    (
      {
        AuthenticationRequired: 'نشست معتبر نیست. دوباره وارد شوید.',
        PermissionDenied: 'اجازه انجام این کار را ندارید.',
        PreconditionFailed: 'اطلاعات تغییر کرده است. صفحه را تازه کنید.',
        Conflict: 'این تغییر با اطلاعات موجود سازگار نیست.',
        PublishNotReady: 'شرایط انتشار کامل نیست؛ نتیجه بررسی را ببینید.',
        ValidationError: 'اطلاعات وارد شده معتبر نیست.',
        RateLimited: 'تعداد درخواست زیاد است؛ کمی صبر کنید.',
      } as Record<string, string>
    )[error.code] ?? 'انجام درخواست ممکن نشد. شناسه پیگیری: ' + error.requestId
  );
}
export function Field({
  name,
  label,
  type = 'text',
  value,
  defaultValue,
  required = true,
}: {
  name: string;
  label: string;
  type?: string;
  value?: string;
  defaultValue?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={defaultValue ?? value}
        required={required}
        maxLength={type === 'password' ? 1024 : 1000}
      />
    </label>
  );
}
