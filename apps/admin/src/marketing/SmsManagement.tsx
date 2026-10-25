import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { adminErrorText } from '../errors/admin-errors.js';
import type { components } from '@daromarket/api-client';
import {
  Bell,
  CheckCircle2,
  FileClock,
  MessageSquareText,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import './SmsManagement.css';

type S = components['schemas'];
type Template = S['SmsTemplateView'];
type Revision = S['SmsTemplateRevision'];
type Delivery = S['SmsDeliveryLogView'];
type Provider = S['SmsProviderTemplateView'];
type Section = 'templates' | 'history' | 'delivery' | 'provider';

const examples: Record<string, string> = {
  otp: '۱۲۳۴۵۶',
  order_number: 'DM-14050717-12345678',
  shipping_provider: 'پست',
  tracking_code: '۲۴۵۷۸۹۱۳',
  product_name: 'سرم آبرسان',
};
const formats = new Intl.NumberFormat('fa-IR');
function preview(body: string) {
  return body.replace(/\{([a-z_]+)\}/g, (_all: string, code: string) => examples[code] || '—');
}
function timestamp(value: string) {
  return new Date(value).toLocaleString('fa-IR', { dateStyle: 'medium', timeStyle: 'short' });
}
function statusText(status: string): string {
  return (
    (
      {
        Approved: 'تأییدشده',
        PendingReview: 'در انتظار تأیید',
        Rejected: 'ردشده',
        unverified: 'بررسی‌نشده',
        accepted: 'پذیرفته‌شده',
        delivered: 'تحویل‌شده',
        pending: 'در صف',
        failed: 'ناموفق',
        unknown: 'نامشخص',
      } as Record<string, string>
    )[status] || status
  );
}
export function SmsManagement({ capabilities }: { capabilities: string[] }) {
  const canEdit = capabilities.includes('content.edit');
  const canPublish = capabilities.includes('content.publish');
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selected, setSelected] = useState('');
  const [section, setSection] = useState<Section>('templates');
  const [draft, setDraft] = useState('');
  const [providerName, setProviderName] = useState('');
  const [reason, setReason] = useState('');
  const [history, setHistory] = useState<Revision[]>([]);
  const [delivery, setDelivery] = useState<Delivery[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const current = useMemo(
    () => templates.find((t) => t.eventKey === selected),
    [templates, selected],
  );
  const isEdited =
    !!current &&
    (draft !== current.draftBody || providerName !== (current.draftProviderTemplate ?? ''));
  function choose(key: string, items = templates) {
    setSelected(key);
    const next = items.find((t) => t.eventKey === key);
    setDraft(next?.draftBody ?? '');
    setProviderName(next?.draftProviderTemplate ?? '');
    setReason('');
    setError('');
    setMessage('');
  }
  async function load(preferred = selected) {
    const response = await api.call('admin.sms.template.list');
    setTemplates(response.items);
    const key = response.items.some((i) => i.eventKey === preferred)
      ? preferred
      : (response.items[0]?.eventKey ?? '');
    if ((key && !isEdited) || !selected) choose(key, response.items);
    setLoading(false);
  }
  useEffect(() => {
    let active = true;
    void api
      .call('admin.sms.template.list')
      .then((response) => {
        if (!active) return;
        setTemplates(response.items);
        const first = response.items[0];
        if (first) choose(first.eventKey, response.items);
        setLoading(false);
      })
      .catch((failure) => {
        if (active) {
          setLoading(false);
          setError('دریافت الگوهای پیامک: ' + adminErrorText(failure));
        }
      });
    return () => {
      active = false;
    };
  }, []);
  async function loadExtra(next: Section) {
    setSection(next);
    setError('');
    if (next === 'templates') return;
    setBusy('load-' + next);
    try {
      if (next === 'history' && selected)
        setHistory(
          (await api.call('admin.sms.template.history', { params: { id: selected } })).items,
        );
      if (next === 'delivery') setDelivery((await api.call('admin.sms.delivery.list')).items);
      if (next === 'provider') setProviders((await api.call('admin.sms.provider.list')).items);
    } catch (failure) {
      setError('دریافت اطلاعات پیامک: ' + adminErrorText(failure));
    } finally {
      setBusy('');
    }
  }
  async function run(label: string, action: () => Promise<Template>) {
    if (!current || busy) return;
    setBusy(label);
    setError('');
    setMessage('');
    try {
      const response = await action();
      setTemplates((all) => all.map((t) => (t.eventKey === response.eventKey ? response : t)));
      choose(
        response.eventKey,
        templates.map((t) => (t.eventKey === response.eventKey ? response : t)),
      );
      setMessage(label + ' با موفقیت انجام شد.');
      if (section === 'history') {
        try {
          setHistory(
            (await api.call('admin.sms.template.history', { params: { id: response.eventKey } }))
              .items,
          );
        } catch (failure) {
          setError('تغییرات ذخیره شد، اما دریافت تاریخچه ناموفق بود: ' + adminErrorText(failure));
        }
      }
    } catch (failure) {
      setError(label + ': ' + adminErrorText(failure));
    } finally {
      setBusy('');
    }
  }
  if (loading)
    return (
      <section className="sms-manager" role="status">
        در حال دریافت تنظیمات پیامک‌ها…
      </section>
    );
  return (
    <main className="sms-manager" dir="rtl">
      <div className="page-header sms-manager__header">
        <div>
          <span className="sms-manager__eyebrow">
            <MessageSquareText size={17} aria-hidden="true" /> ارتباط با مشتریان
          </span>
          <h1>مدیریت پیامک‌ها</h1>
          <p>متن پیام‌ها، نسخه‌های انتشار و ارتباط با کاوه‌نگار را بدون تغییر کد مدیریت کنید.</p>
        </div>
        <button className="button" disabled={!!busy} onClick={() => void load()}>
          <RefreshCw size={16} /> به‌روزرسانی
        </button>
      </div>
      <div className="sms-manager__info" role="note">
        <ShieldCheck size={22} aria-hidden="true" />
        <p>
          ارسال خودکار رویدادها تا تکمیل اتصال و تأیید سیاست ارسال غیرفعال است. انتشار داخلی
          به‌معنای تحویل SMS نیست. الگوی OTP فقط پس از تأیید واقعی کاوه‌نگار قابل انتشار است.
        </p>
      </div>
      <div className="sms-manager__layout">
        <aside className="sms-manager__side" aria-label="رویدادهای پیامک">
          <h2>رویدادهای پیامک</h2>
          <div className="sms-manager__template-nav">
            {templates.map((t) => (
              <button
                key={t.eventKey}
                className={
                  'sms-manager__template ' + (selected === t.eventKey ? 'is-selected' : '')
                }
                aria-current={selected === t.eventKey ? 'true' : undefined}
                onClick={() => {
                  choose(t.eventKey);
                  setSection('templates');
                }}
              >
                <span>
                  <b>{t.title}</b>
                  <small>{t.channel === 'otp' ? 'الگوی اعتبارسنجی' : 'پیامک تراکنشی'}</small>
                </span>
                <span
                  className={'sms-manager__dot ' + (t.enabled ? 'is-on' : '')}
                  title={t.enabled ? 'فعال' : 'غیرفعال'}
                />
              </button>
            ))}
          </div>
        </aside>
        <div className="sms-manager__content">
          <nav className="sms-manager__tabs" aria-label="بخش‌های مدیریت پیامک">
            {(
              [
                ['templates', 'ویرایش الگو', MessageSquareText],
                ['history', 'تاریخچه', FileClock],
                ['delivery', 'گزارش ارسال', Bell],
                ['provider', 'کاوه‌نگار', ShieldCheck],
              ] as const
            ).map(([key, title, Icon]) => (
              <button
                key={key}
                type="button"
                aria-current={section === key ? 'page' : undefined}
                className={section === key ? 'is-active' : ''}
                onClick={() => void loadExtra(key)}
              >
                <Icon size={17} />
                {title}
              </button>
            ))}
          </nav>
          {error && (
            <p className="sms-manager__error" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="sms-manager__success" role="status">
              {message}
            </p>
          )}
          {!!busy && (
            <p className="sms-manager__progress" role="status">
              در حال پردازش درخواست…
            </p>
          )}
          {section === 'templates' && current && (
            <section className="sms-manager__editor">
              <div className="sms-manager__editor-header">
                <div>
                  <span className="sms-manager__eyebrow">
                    رویداد: <bdi dir="ltr">{current.eventKey}</bdi>
                  </span>
                  <h2>{current.title}</h2>
                  <p>
                    نسخه پیش‌نویس: {formats.format(Number(current.version))} · نسخه منتشرشده:{' '}
                    {current.publishedVersion === null
                      ? 'ندارد'
                      : formats.format(current.publishedVersion)}
                  </p>
                </div>
                <span className={'sms-manager__state ' + (current.enabled ? 'is-on' : '')}>
                  {current.enabled ? 'فعال' : 'غیرفعال'}
                </span>
              </div>
              <div className="sms-manager__edit-grid">
                <div className="sms-manager__fields">
                  <label htmlFor="sms-body">متن پیامک</label>
                  <textarea
                    id="sms-body"
                    rows={6}
                    maxLength={1800}
                    value={draft}
                    disabled={!canEdit || !!busy}
                    onChange={(event) => setDraft(event.currentTarget.value)}
                    placeholder="متن پیامک همراه با متغیرهای مجاز"
                  />
                  <p className="sms-manager__hint">
                    متغیرهای مجاز (برای درج در متن روی هر مورد کلیک کنید):
                  </p>
                  <div className="sms-manager__tokens">
                    {current.variables.map((variable) => (
                      <button
                        key={variable}
                        type="button"
                        disabled={!canEdit || !!busy}
                        onClick={() =>
                          setDraft(
                            (body) => body + (body.endsWith(' ') ? '' : ' ') + '{' + variable + '}',
                          )
                        }
                      >
                        <bdi dir="ltr">{'{' + variable + '}'}</bdi>
                      </button>
                    ))}
                  </div>
                  <small className="sms-manager__hint">
                    طول متن: {formats.format(draft.length)} کاراکتر · متن پیامک طولانی ممکن است چند
                    بخش محاسبه شود.
                  </small>
                  {current.channel === 'otp' && (
                    <>
                      <label htmlFor="sms-provider-template">
                        نام الگوی Verify/Lookup کاوه‌نگار
                      </label>
                      <input
                        id="sms-provider-template"
                        dir="ltr"
                        autoComplete="off"
                        value={providerName}
                        disabled={!canEdit || !!busy}
                        placeholder="daromarketlogin"
                        onChange={(event) => setProviderName(event.currentTarget.value)}
                      />
                      <p className="sms-manager__hint">
                        برای تغییر متن OTP یک نام الگوی جدید انتخاب کنید تا نسخه تأییدشده فعلی از
                        کار نیفتد. تأیید فعلی پیش‌نویس: {statusText(current.providerApproval)}
                      </p>
                      <p className="sms-manager__hint">
                        ارسال الگو به کاوه‌نگار با تبدیل <bdi dir="ltr">{'{otp}'}</bdi> به{' '}
                        <bdi dir="ltr">%token</bdi> انجام می‌شود.
                      </p>
                    </>
                  )}
                  <label htmlFor="sms-reason">دلیل تغییر (ثبت در Audit Log)</label>
                  <input
                    id="sms-reason"
                    value={reason}
                    maxLength={500}
                    disabled={!canEdit || !!busy}
                    onChange={(e) => setReason(e.currentTarget.value)}
                    placeholder="مثلاً اصلاح متن اطلاع‌رسانی مشتری"
                  />
                </div>
                <aside className="sms-manager__preview">
                  <div>
                    <Sparkles size={19} aria-hidden="true" />
                    <h3>پیش‌نمایش پیامک</h3>
                  </div>
                  <div className="sms-manager__bubble" dir="rtl">
                    {preview(draft)}
                  </div>
                  <small>این پیش‌نمایش فقط نمایشی است و پیامک واقعی ارسال نمی‌کند.</small>
                  {current.publishedBody && (
                    <div className="sms-manager__current">
                      <h4>متن منتشرشده فعلی</h4>
                      <p>{current.publishedBody}</p>
                    </div>
                  )}
                </aside>
              </div>
              {canPublish &&
                current.channel === 'transactional' &&
                current.enabled &&
                current.publishedBody && (
                  <div className="sms-manager__info" role="note">
                    <p>
                      ارسال آزمایشی فقط به شماره مجاز تعریف‌شده در تنظیمات خصوصی Backend انجام
                      می‌شود. پیش از ارسال، فعال بودن سرویس و هزینه پیامک را بررسی کنید.
                    </p>
                    <button
                      className="button"
                      type="button"
                      disabled={!!busy || isEdited || reason.trim().length < 3}
                      onClick={() => {
                        if (
                          !window.confirm(
                            'پیامک آزمایشی به شماره مجاز تنظیم‌شده در Backend در صف ارسال قرار گیرد؟',
                          )
                        )
                          return;
                        setBusy('test-send');
                        setError('');
                        setMessage('');
                        void api
                          .call('admin.sms.test.send', {
                            body: {
                              eventKey: current.eventKey as S['SmsTestSendWrite']['eventKey'],
                              reason,
                            },
                          })
                          .then(
                            () =>
                              setMessage(
                                'درخواست ارسال آزمایشی در صف ثبت شد؛ وضعیت را در گزارش ارسال بررسی کنید.',
                              ),
                            (failure) =>
                              setError('ارسال آزمایشی پیامک: ' + adminErrorText(failure)),
                          )
                          .finally(() => setBusy(''));
                      }}
                    >
                      ارسال تست کنترل‌شده
                    </button>
                  </div>
                )}
              <div className="sms-manager__actions">
                {canEdit && (
                  <button
                    type="button"
                    className="button button--primary"
                    disabled={!isEdited || reason.trim().length < 3 || !!busy}
                    onClick={() =>
                      void run('ذخیره پیش‌نویس', () =>
                        api.call('admin.sms.template.update', {
                          params: { id: current.eventKey },
                          version: current.version,
                          body: {
                            body: draft,
                            providerTemplate: current.channel === 'otp' ? providerName : null,
                            reason,
                          },
                        }),
                      )
                    }
                  >
                    ذخیره پیش‌نویس
                  </button>
                )}
                {canPublish && (
                  <>
                    {current.channel === 'otp' && (
                      <>
                        <button
                          type="button"
                          className="button"
                          disabled={isEdited || !!busy || reason.trim().length < 3}
                          onClick={() =>
                            void run('ارسال برای تأیید کاوه‌نگار', () =>
                              api.call('admin.sms.template.submit', {
                                params: { id: current.eventKey },
                                version: current.version,
                                body: { reason },
                              }),
                            )
                          }
                        >
                          <Send size={16} /> ارسال الگو برای تأیید
                        </button>
                        <button
                          type="button"
                          className="button"
                          disabled={isEdited || !!busy || reason.trim().length < 3}
                          onClick={() =>
                            void run('بررسی وضعیت کاوه‌نگار', () =>
                              api.call('admin.sms.template.sync', {
                                params: { id: current.eventKey },
                                version: current.version,
                                body: { reason },
                              }),
                            )
                          }
                        >
                          <RefreshCw size={16} /> دریافت وضعیت تأیید
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="button button--primary"
                      disabled={
                        isEdited ||
                        !!busy ||
                        reason.trim().length < 3 ||
                        (current.channel === 'otp' && current.providerApproval !== 'Approved')
                      }
                      onClick={() =>
                        void run('انتشار نسخه', () =>
                          api.call('admin.sms.template.publish', {
                            params: { id: current.eventKey },
                            version: current.version,
                            body: { reason },
                          }),
                        )
                      }
                    >
                      <CheckCircle2 size={17} /> انتشار نسخه جدید
                    </button>
                    <button
                      type="button"
                      className="button"
                      disabled={
                        isEdited || !!busy || !current.publishedBody || reason.trim().length < 3
                      }
                      onClick={() =>
                        void run(current.enabled ? 'غیرفعال‌سازی' : 'فعال‌سازی', () =>
                          api.call('admin.sms.template.toggle', {
                            params: { id: current.eventKey },
                            version: current.version,
                            body: { enabled: !current.enabled, reason },
                          }),
                        )
                      }
                    >
                      {current.enabled ? 'غیرفعال کردن رویداد' : 'فعال کردن رویداد'}
                    </button>
                  </>
                )}
              </div>
            </section>
          )}
          {section === 'history' && (
            <section className="sms-manager__table-section">
              <h2>تاریخچه تغییرات {current?.title}</h2>
              {!history.length ? (
                <p className="sms-manager__hint">تاریخچه‌ای برای این الگو ثبت نشده است.</p>
              ) : (
                <div className="sms-manager__table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>نسخه</th>
                        <th>عملیات</th>
                        <th>دلیل</th>
                        <th>متن</th>
                        <th>تاریخ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((item) => (
                        <tr key={item.version}>
                          <td>{item.version}</td>
                          <td>{item.action}</td>
                          <td>{item.reason}</td>
                          <td className="sms-manager__history-body">{item.body}</td>
                          <td>{timestamp(item.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
          {section === 'delivery' && (
            <section className="sms-manager__table-section">
              <h2>تاریخچه ارسال‌ها</h2>
              <p className="sms-manager__hint">
                در این گزارش فقط چهار رقم آخر گیرنده نمایش داده می‌شود. تأیید ارائه‌دهنده به‌معنی
                تحویل به گوشی نیست.
              </p>
              {!delivery.length ? (
                <div className="sms-manager__empty">
                  هنوز پیامکی از فرآیند ارسال قابل‌پیگیری ثبت نشده است.
                </div>
              ) : (
                <div className="sms-manager__table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>رویداد</th>
                        <th>گیرنده</th>
                        <th>وضعیت</th>
                        <th>شناسه کاوه‌نگار</th>
                        <th>تاریخ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {delivery.map((item) => (
                        <tr key={item.id}>
                          <td>{item.eventKey}</td>
                          <td>{item.recipientHint}</td>
                          <td>{statusText(item.state)}</td>
                          <td>{item.providerMessageId ?? '—'}</td>
                          <td>{timestamp(item.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
          {section === 'provider' && (
            <section className="sms-manager__table-section">
              <h2>الگوهای تأیید کاوه‌نگار</h2>
              <p className="sms-manager__hint">
                فهرست مستقیم از سرویس کاوه‌نگار خوانده می‌شود؛ Secret در مرورگر ارسال یا نمایش داده
                نمی‌شود.
              </p>
              <button
                type="button"
                disabled={!!busy}
                className="button"
                onClick={() => void loadExtra('provider')}
              >
                <RefreshCw size={16} /> دریافت مجدد الگوها
              </button>
              {!providers.length ? (
                <div className="sms-manager__empty">
                  الگویی دریافت نشد. تنظیمات سرویس و کلید خصوصی را در Backend بررسی کنید.
                </div>
              ) : (
                <div className="sms-manager__table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>نام</th>
                        <th>متن ثبت‌شده</th>
                        <th>وضعیت تأیید</th>
                      </tr>
                    </thead>
                    <tbody>
                      {providers.map((item) => (
                        <tr key={item.name}>
                          <td>
                            <bdi dir="ltr">{item.name}</bdi>
                          </td>
                          <td>{item.smsMessage}</td>
                          <td>{statusText(item.approvalStatus)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
