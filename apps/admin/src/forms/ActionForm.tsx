import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CommerceError } from '@daromarket/api-client';
import { FeedbackNotice, type FeedbackTone } from '../FeedbackNotice.js';
import { AdminErrorNotice } from '../errors/AdminErrorNotice.js';
import { expandEditorDetails } from './expandEditorDetails.js';
import {
  adminErrorText,
  describeAdminError,
  type AdminErrorDetails,
} from '../errors/admin-errors.js';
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
    const data = new FormData(form);
    setBusy(true);
    setMessage('');
    setTone('info');
    setFailure(null);
    try {
      await action(data);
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
      onSubmit={(e) => void submit(e)}
      onInvalidCapture={(event) => {
        if (event.target instanceof HTMLElement) expandEditorDetails(event.target);
      }}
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
      <AdminErrorNotice id={statusId} error={failure} />
    </form>
  );
}
export function errorText(error: CommerceError): string {
  return adminErrorText(error);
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
