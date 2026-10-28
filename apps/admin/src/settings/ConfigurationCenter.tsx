import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';
import { errorText } from '../forms/ActionForm.js';

type View = components['schemas']['SystemConfigurationView'];
type Item = View['items'][number];

const serviceLabels: Record<string, string> = {
  zibal: 'زیبال',
  digipay: 'دیجی‌پی',
  tapin: 'تاپین',
  kavenegar: 'کاوه‌نگار',
  niksms: 'نیک‌اس‌ام‌اس',
  infrastructure: 'زیرساخت و امنیت',
};

function errorMessage(error: unknown): string {
  return error instanceof CommerceError
    ? errorText(error)
    : 'ارتباط با سرویس انجام نشد؛ مجدداً تلاش کنید.';
}

export function ConfigurationCenter({ capabilities }: { capabilities: string[] }) {
  const canRead = capabilities.includes('system.config.read');
  const canManage = capabilities.includes('system.config.manage');
  const canRotate = capabilities.includes('system.config.rotate');
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [success, setSuccess] = useState('');
  const [service, setService] = useState('all');
  const [selected, setSelected] = useState('');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');

  async function load() {
    if (!canRead) return;
    setFailure('');
    try {
      setView(await api.call('admin.systemConfig.list'));
    } catch (error) {
      setFailure(errorMessage(error));
    }
  }

  useEffect(() => {
    void load();
  }, [canRead]);

  const grouped = useMemo(() => {
    const items = view?.items ?? [];
    const filtered = service === 'all' ? items : items.filter((item) => item.service === service);
    const groups = new Map<string, Item[]>();
    for (const entry of filtered)
      groups.set(entry.service, [...(groups.get(entry.service) ?? []), entry]);
    return [...groups.entries()];
  }, [view, service]);
  const item = view?.items.find((entry) => entry.key === selected);
  const editable =
    !!item && item.kind !== 'deployment' && canManage && (item.kind !== 'secret' || canRotate);

  function choose(next: Item) {
    setSelected(next.key);
    setValue(''); // Never place a secret already saved on the server into browser state.
    setReason('');
    setFailure('');
    setSuccess('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item || !editable || !view?.vaultReady || busy) return;
    setBusy(true);
    setFailure('');
    setSuccess('');
    try {
      const updated = await api.call('admin.systemConfig.replace', {
        params: { id: item.key },
        version: item.version,
        body: { value, reason },
      });
      setView(updated);
      setSuccess(
        'تغییر به‌صورت رمزنگاری‌شده ذخیره شد؛ برای اعمال، API و Worker باید به‌صورت کنترل‌شده مجدداً راه‌اندازی شوند.',
      );
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setValue('');
      setBusy(false);
    }
  }

  if (!canRead)
    return (
      <div className="info-banner">برای مشاهدهٔ تنظیمات، دسترسی system.config.read لازم است.</div>
    );

  return (
    <div className="configuration-center">
      <div className="page-header">
        <div>
          <h1>مرکز تنظیمات و اتصال سرویس‌ها</h1>
          <p>مشاهدهٔ وضعیت کانفیگ‌ها، تغییر تنظیمات مجاز و تعویض امن کلیدهای اتصال.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={busy}>
          تازه‌سازی وضعیت
        </button>
      </div>

      <div className="info-banner">
        مقدار Secret هیچ‌وقت از سرور دریافت یا نمایش داده نمی‌شود. ذخیرهٔ تغییرات، به‌معنای فعال‌شدن
        آن نیست؛ اعمال تنظیمات پس از راه‌اندازی مجدد کنترل‌شدهٔ <b>API و Worker</b> انجام می‌شود.
        کلیدهای پایگاه‌داده، رمزنگاری، Session و فضای فایل فقط در تنظیمات محرمانهٔ هاست مدیریت
        می‌شوند.
      </div>

      <div className="access-summary-grid">
        <article className="metric-card">
          <p>محدودهٔ استقرار</p>
          <strong dir="ltr">{view?.scope ?? '...'}</strong>
        </article>
        <article className="metric-card">
          <p>مخزن امن</p>
          <strong>{view?.vaultReady ? 'آماده' : 'غیرفعال'}</strong>
        </article>
        <article className="metric-card">
          <p>تغییرات در انتظار اعمال</p>
          <strong>{view?.requiresServiceRestart ? 'وجود دارد' : 'گزارش نشده'}</strong>
        </article>
      </div>

      {view && !view.vaultReady && (
        <div className="info-banner" role="status">
          ویرایش تا زمان تنظیم DARO_CONFIG_SCOPE و DARO_CONFIG_VAULT_KEY در Secret Store هاست
          غیرفعال است. هیچ کلید محرمانه‌ای را در فرم عمومی یا مخزن Git وارد نکنید.
        </div>
      )}
      {view?.requiresServiceRestart && (
        <p role="status" className="info-banner">
          تغییر ذخیره‌شده‌ای در این نمونهٔ API هنوز فعال نیست. برای پرداخت و ارسال واقعی، هر دو
          سرویس باید با نسخهٔ یکسان راه‌اندازی مجدد شوند.
        </p>
      )}
      {failure && (
        <p role="alert" className="admin-error">
          {failure}
        </p>
      )}
      {success && (
        <p role="status" className="info-banner">
          {success}
        </p>
      )}

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>سرویس‌ها و متغیرها</h2>
            <p>وضعیت «تنظیم‌شده» صرفاً وجود کلید را نشان می‌دهد، نه صحت ارتباط با سرویس.</p>
          </div>
          <label>
            فیلتر سرویس{' '}
            <select value={service} onChange={(event) => setService(event.target.value)}>
              <option value="all">همه</option>
              {Object.entries(serviceLabels).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {grouped.map(([group, items]) => (
          <div key={group}>
            <h3>{serviceLabels[group] ?? group}</h3>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>کانفیگ</th>
                    <th>وضعیت</th>
                    <th>منبع</th>
                    <th>اعمال در API</th>
                    <th>عملیات</th>
                  </tr>
                </thead>
                <tbody>
                  {(items ?? []).map((entry) => (
                    <tr key={entry.key}>
                      <td>
                        <b>{entry.title}</b>
                        <small dir="ltr">{entry.key}</small>
                      </td>
                      <td>{entry.configured ? 'تنظیم‌شده' : 'ثبت نشده'}</td>
                      <td>
                        {entry.source === 'vault'
                          ? 'مخزن امن'
                          : entry.source === 'environment'
                            ? 'محیط استقرار'
                            : 'نامشخص'}
                      </td>
                      <td>{entry.appliedToApi ? 'طبق آخرین راه‌اندازی' : 'نیازمند راه‌اندازی'}</td>
                      <td>
                        {entry.kind === 'deployment' ? (
                          <span>فقط از هاست</span>
                        ) : (
                          <button
                            type="button"
                            className="table-action"
                            disabled={!canManage || (entry.kind === 'secret' && !canRotate)}
                            onClick={() => choose(entry)}
                          >
                            {entry.kind === 'secret' ? 'تعویض کلید' : 'ویرایش'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </section>

      {item && editable && (
        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>ویرایش {item.title}</h2>
              <p dir="ltr">{item.key}</p>
            </div>
            <button type="button" onClick={() => setSelected('')}>
              بستن
            </button>
          </div>
          <p>{item.hint}</p>
          {item.kind === 'secret' && (
            <p className="info-banner">
              این فرم مقدار قبلی کلید را برنمی‌گرداند. بعد از ذخیره، کلید جدید نیز قابل‌نمایش نیست.
              نشست دارای احراز هویت دومرحله‌ای لازم است.
            </p>
          )}
          <form
            className="editor-form editor-form--compact"
            onSubmit={(event) => void submit(event)}
          >
            <label>
              {item.kind === 'secret' ? 'کلید / Secret جدید' : 'مقدار جدید'}
              <input
                type={item.kind === 'secret' ? 'password' : 'text'}
                autoComplete="off"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder={
                  item.kind === 'setting' ? (item.value ?? '') : 'مقدار جدید را وارد کنید'
                }
                required
              />
            </label>
            <label>
              دلیل تغییر
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                minLength={8}
                maxLength={300}
                required
              />
            </label>
            <button
              type="submit"
              disabled={busy || !view?.vaultReady || value.length === 0 || reason.trim().length < 8}
            >
              {busy ? 'در حال ذخیره...' : 'ذخیرهٔ امن و آماده‌سازی برای اعمال'}
            </button>
          </form>
        </section>
      )}

      <section className="panel-card">
        <h2>تنظیمات عملیاتی دیگر</h2>
        <p>
          این تنظیمات از قبل صفحه و قرارداد مدیریتی مستقل دارند؛ برای جلوگیری از دو منبع حقیقت از
          همان صفحات استفاده می‌کنیم.
        </p>
        <p>
          <Link to="/settings/checkout">حداقل مبلغ سبد خرید</Link> ·{' '}
          <Link to="/marketing/feature-flags">فیچر فلگ‌ها</Link> ·{' '}
          <Link to="/marketing/sms">قالب و صف ارسال پیامک</Link> ·{' '}
          <Link to="/shipping">روش‌های ارسال</Link>
        </p>
      </section>
    </div>
  );
}
