import { useEffect, useState, type FormEvent } from 'react';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { describeAdminError, type AdminErrorDetails } from '../errors/admin-errors.js';
import { AdminErrorNotice } from '../errors/AdminErrorNotice.js';
import { latinDigits } from '../digits.js';

type Policy = components['schemas']['CheckoutPolicyView'];
const tomanFormat = new Intl.NumberFormat('fa-IR');

function toman(irr: string) {
  return tomanFormat.format(BigInt(irr) / 10n) + ' تومان';
}

export function CheckoutPolicyAdmin({ capabilities }: { capabilities: string[] }) {
  const [policy, setPolicy] = useState<Policy>();
  const [error, setError] = useState('');
  const [apiFailure, setApiFailure] = useState<AdminErrorDetails | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const canWrite = capabilities.includes('pricing.change');

  async function refresh() {
    setPolicy(await api.call('admin.checkout.policy.get'));
  }

  useEffect(() => {
    void refresh().catch((failure) => setApiFailure(describeAdminError(failure)));
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!policy || !canWrite) return;
    setApiFailure(null);
    const form = new FormData(event.currentTarget);
    const amountValue = form.get('minimumToman');
    const reasonValue = form.get('reason');
    const text = typeof amountValue === 'string' ? latinDigits(amountValue.trim()) : '';
    const reason = typeof reasonValue === 'string' ? reasonValue.trim() : '';
    if (!/^(0|[1-9][0-9]*)$/.test(text) || BigInt(text) > 1000000000000000n) {
      setError('مبلغ را به عدد صحیح غیرمنفی و به تومان وارد کنید.');
      return;
    }
    if (reason.length < 3) {
      setError('برای ثبت تغییر، دلیل حداقل ۳ کاراکتری وارد کنید.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const value = await api.call('admin.checkout.policy.update', {
        version: policy.version,
        body: { minimumOrderSubtotalIrr: (BigInt(text) * 10n).toString(), reason },
      });
      setPolicy(value);
      setMessage('حداقل مبلغ سبد خرید ذخیره شد و در خریدهای بعدی اعمال می‌شود.');
    } catch (failure) {
      // A refresh here would remount the version-keyed form and erase draft values.
      // Leave recovery / refresh as an explicit operator action.
      setApiFailure(describeAdminError(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-page">
      <header className="page-header">
        <div>
          <h1>تنظیمات سفارش</h1>
          <p>حداقل مبلغ مجاز خرید را برای همه سبدها و Checkout تعیین کنید.</p>
        </div>
      </header>
      {error && (
        <p role="alert" className="ui-feedback ui-feedback--warning">
          {error}
        </p>
      )}
      <AdminErrorNotice error={apiFailure} />
      {message && (
        <p role="status" className="ui-feedback ui-feedback--success">
          {message}
        </p>
      )}
      {!policy ? (
        <p role="status">در حال دریافت تنظیمات…</p>
      ) : (
        <div className="admin-card">
          <h2>حداقل مبلغ سبد خرید</h2>
          <p>
            مبلغ فعلی: <strong>{toman(policy.minimumOrderSubtotalIrr)}</strong>
            {policy.minimumOrderSubtotalIrr === '0' && ' (غیرفعال)'}
          </p>
          <p className="muted">
            مبنا جمع کالاها پس از تخفیف، بدون هزینه ارسال است. اگر جمع کالاها کمتر از حداقل باشد،
            کاربر مبلغ باقی‌مانده را در سبد می‌بیند و نمی‌تواند سفارش ثبت کند.
          </p>
          <form key={policy.version} onSubmit={(event) => void save(event)}>
            <label>
              حداقل خرید (تومان)
              <input
                name="minimumToman"
                required
                type="text"
                inputMode="numeric"
                dir="ltr"
                pattern="[0-9۰-۹٠-٩]+"
                defaultValue={(BigInt(policy.minimumOrderSubtotalIrr) / 10n).toString()}
                disabled={!canWrite || busy}
              />
            </label>
            <p className="muted">برای برداشتن این محدودیت، صفر وارد کنید.</p>
            {canWrite && (
              <>
                <label>
                  دلیل تغییر
                  <textarea
                    name="reason"
                    required
                    minLength={3}
                    maxLength={500}
                    defaultValue="به‌روزرسانی حداقل مبلغ سبد خرید"
                    disabled={busy}
                    rows={2}
                  />
                </label>
                <button className="ui-button" type="submit" disabled={busy}>
                  {busy ? 'در حال ذخیره…' : 'ذخیره تنظیمات'}
                </button>
              </>
            )}
          </form>
          <p className="muted">آخرین تغییر: {new Date(policy.updatedAt).toLocaleString('fa-IR')}</p>
          {!canWrite && <p>دسترسی تغییر تنظیمات برای حساب شما فعال نیست.</p>}
        </div>
      )}
    </section>
  );
}
