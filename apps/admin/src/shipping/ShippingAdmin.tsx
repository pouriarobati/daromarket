import { useEffect, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { formText } from '../form.js';
import { AdminFileInput, StatusBadge, uploadReadyMedia } from '../merchandising/AdminUi.js';

type S = components['schemas'];
type Rule = S['ShippingRuleView'];

function toman(irr: string | null) {
  if (irr === null) return '—';
  return new Intl.NumberFormat('fa-IR').format(BigInt(irr) / 10n) + ' تومان';
}

function tomanInput(irr: string | null | undefined) {
  return irr ? (BigInt(irr) / 10n).toString() : '';
}

function irrFromToman(value: string): string;
function irrFromToman(value: string, optional: true): string | null;
function irrFromToman(value: string, optional = false): string | null {
  const text = value.trim();
  if (optional && !text) return null;
  if (!/^[0-9]+$/.test(text)) throw new Error('invalid-money');
  return (BigInt(text) * 10n).toString();
}

function mediaPreview(media: S['MediaView'] | null): string | null {
  if (!media) return null;
  return [...media.derivatives].sort((a, b) => b.width - a.width)[0]?.url ?? null;
}

export function ShippingAdmin({ capabilities }: { capabilities: string[] }) {
  const [rules, setRules] = useState<Rule[]>([]);
  const [editing, setEditing] = useState<Rule | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const canWrite = capabilities.includes('order.transition');
  const canUpload = capabilities.includes('media.upload') && capabilities.includes('media.manage');

  async function load() {
    setRules((await api.call('admin.shipping.rule.list')).items);
  }

  useEffect(() => {
    void load().catch(() => setError('دریافت تنظیمات ارسال انجام نشد.'));
  }, []);

  const existingIcon = editing ? mediaPreview(editing.methodIcon) : null;

  return (
    <div className="shipping-admin">
      <div className="page-header">
        <div>
          <h1>روش‌های ارسال</h1>
          <p>نام، آیکون، توضیحات، هزینه، محدوده و زمان تقریبی تحویل را مدیریت کنید.</p>
        </div>
        {canWrite && editing && (
          <button type="button" className="button" onClick={() => setEditing(null)}>
            افزودن روش جدید
          </button>
        )}
      </div>

      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      {canWrite && (
        <form
          key={editing?.rateId ?? 'create'}
          className="editor-form shipping-admin__form"
          onSubmit={(event) => {
            event.preventDefault();
            const formElement = event.currentTarget;
            const form = new FormData(formElement);
            setError('');
            setMessage('');

            void (async () => {
              let amountIrr: string;
              let freeOverIrr: string | null;
              try {
                amountIrr = irrFromToman(formText(form, 'amountToman'));
                freeOverIrr = irrFromToman(formText(form, 'freeOverToman'), true);
              } catch {
                throw new Error('money');
              }

              let methodIconMediaAssetId = editing?.methodIconMediaAssetId ?? null;
              if (form.get('removeIcon') === 'on') methodIconMediaAssetId = null;

              const icon = form.get('methodIcon');
              if (icon instanceof File && icon.size) {
                if (!canUpload) throw new Error('media-permission');
                methodIconMediaAssetId = await uploadReadyMedia(icon);
              }

              await api.call('admin.shipping.rule.upsert', {
                body: {
                  zoneName: formText(form, 'zoneName'),
                  province: formText(form, 'province'),
                  city: formText(form, 'city') || null,
                  methodCode: formText(form, 'methodCode'),
                  methodName: formText(form, 'methodName'),
                  methodDescription: formText(form, 'methodDescription') || null,
                  methodIconMediaAssetId,
                  sortOrder: Number(formText(form, 'sortOrder')),
                  trackingEnabled: form.get('trackingEnabled') === 'on',
                  etaMinDays: Number(formText(form, 'etaMinDays')),
                  etaMaxDays: Number(formText(form, 'etaMaxDays')),
                  amountIrr,
                  freeOverIrr,
                  status: formText(form, 'status') as 'active' | 'inactive',
                },
              });

              const wasEditing = Boolean(editing);
              await load();
              setEditing(null);
              formElement.reset();
              setMessage(wasEditing ? 'روش ارسال به‌روزرسانی شد.' : 'روش ارسال ذخیره شد.');
            })().catch((reason: unknown) => {
              if (reason instanceof Error && reason.message === 'money') {
                setError('مقادیر مالی باید عدد صحیح تومان باشند.');
              } else if (reason instanceof Error && reason.message === 'media-permission') {
                setError('برای بارگذاری آیکون دسترسی Media لازم است.');
              } else {
                setError('ذخیره روش ارسال انجام نشد.');
              }
            });
          }}
        >
          <div className="shipping-admin__form-heading">
            <div>
              <h2>{editing ? 'ویرایش روش ارسال' : 'تعریف روش ارسال'}</h2>
              <p>
                هزینه می‌تواند برای هر زون متفاوت باشد؛ مشخصات نمایشی روی خود روش ارسال ذخیره
                می‌شود.
              </p>
            </div>
            {existingIcon && (
              <img className="shipping-admin__icon-preview" src={existingIcon} alt="" />
            )}
          </div>

          <div className="form-grid">
            <label>
              نام زون
              <input
                name="zoneName"
                required
                maxLength={200}
                defaultValue={editing?.zoneName ?? ''}
                readOnly={Boolean(editing)}
              />
            </label>
            <label>
              استان
              <input
                name="province"
                required
                maxLength={120}
                defaultValue={editing?.province ?? ''}
                readOnly={Boolean(editing)}
              />
            </label>
            <label>
              شهر (اختیاری)
              <input
                name="city"
                maxLength={120}
                defaultValue={editing?.city ?? ''}
                readOnly={Boolean(editing)}
              />
            </label>
            <label>
              کد روش
              <input
                name="methodCode"
                required
                pattern="[a-z0-9][a-z0-9_-]{1,63}"
                defaultValue={editing?.methodCode ?? ''}
                readOnly={Boolean(editing)}
                dir="ltr"
              />
            </label>
            <label>
              نام نمایشی
              <input
                name="methodName"
                required
                maxLength={200}
                defaultValue={editing?.methodName ?? ''}
              />
            </label>
            <label>
              ترتیب نمایش
              <input
                name="sortOrder"
                type="number"
                min={0}
                max={10000}
                required
                defaultValue={editing?.sortOrder ?? 0}
              />
            </label>
            <label>
              هزینه (تومان)
              <input
                name="amountToman"
                required
                inputMode="numeric"
                pattern="[0-9]+"
                defaultValue={tomanInput(editing?.amountIrr)}
              />
            </label>
            <label>
              ارسال رایگان از (تومان)
              <input
                name="freeOverToman"
                inputMode="numeric"
                pattern="[0-9]*"
                defaultValue={tomanInput(editing?.freeOverIrr)}
              />
            </label>
            <label>
              حداقل روز
              <input
                name="etaMinDays"
                type="number"
                min={0}
                max={60}
                required
                defaultValue={editing?.etaMinDays ?? 1}
              />
            </label>
            <label>
              حداکثر روز
              <input
                name="etaMaxDays"
                type="number"
                min={0}
                max={90}
                required
                defaultValue={editing?.etaMaxDays ?? 3}
              />
            </label>
            <label>
              وضعیت
              <select name="status" defaultValue={editing?.status ?? 'active'}>
                <option value="active">فعال</option>
                <option value="inactive">غیرفعال</option>
              </select>
            </label>
            <label className="shipping-admin__tracking">
              <input
                name="trackingEnabled"
                type="checkbox"
                defaultChecked={editing?.trackingEnabled ?? true}
              />
              رهگیری فعال
            </label>
          </div>

          <label className="shipping-admin__description">
            توضیحات قابل نمایش به کاربر
            <textarea
              name="methodDescription"
              maxLength={1000}
              rows={3}
              defaultValue={editing?.methodDescription ?? ''}
              placeholder="مثلاً تحویل در همان روز برای سفارش‌های ثبت‌شده تا ساعت ۱۴"
            />
          </label>

          <div className="shipping-admin__media">
            <AdminFileInput
              name="methodIcon"
              label={editing?.methodIconMediaAssetId ? 'جایگزینی آیکون' : 'آیکون روش ارسال'}
              accept="image/png,image/jpeg,image/webp"
            />
            {editing?.methodIconMediaAssetId && (
              <label className="shipping-admin__remove-icon">
                <input name="removeIcon" type="checkbox" /> حذف آیکون فعلی
              </label>
            )}
            {!canUpload && <small>برای بارگذاری آیکون، دسترسی Media Upload/Manage لازم است.</small>}
          </div>

          <button type="submit" className="button button--primary">
            {editing ? 'ذخیره تغییرات' : 'ایجاد روش ارسال'}
          </button>
        </form>
      )}

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>روش</th>
              <th>توضیحات</th>
              <th>محدوده</th>
              <th>هزینه</th>
              <th>رایگان از</th>
              <th>ETA</th>
              <th>وضعیت</th>
              {canWrite && <th>عملیات</th>}
            </tr>
          </thead>
          <tbody>
            {rules.map((rule) => {
              const icon = mediaPreview(rule.methodIcon);
              return (
                <tr key={rule.rateId + ':' + rule.province + ':' + (rule.city ?? '')}>
                  <td>
                    <div className="shipping-admin__method-cell">
                      <span className="shipping-admin__icon-shell">
                        {icon ? <img src={icon} alt="" /> : <span aria-hidden="true">🚚</span>}
                      </span>
                      <span>
                        <strong>{rule.methodName}</strong>
                        <small>
                          {rule.methodCode} · ترتیب {rule.sortOrder}
                        </small>
                      </span>
                    </div>
                  </td>
                  <td>{rule.methodDescription || '—'}</td>
                  <td>
                    {rule.zoneName}
                    <small>
                      {rule.province}
                      {rule.city ? ' / ' + rule.city : ' / همه شهرها'}
                    </small>
                  </td>
                  <td>{toman(rule.amountIrr)}</td>
                  <td>{toman(rule.freeOverIrr)}</td>
                  <td>
                    {rule.etaMinDays} تا {rule.etaMaxDays} روز
                  </td>
                  <td>
                    <StatusBadge status={rule.status} />
                  </td>
                  {canWrite && (
                    <td>
                      <button
                        type="button"
                        className="button"
                        onClick={() => {
                          setEditing(rule);
                          setError('');
                          setMessage('');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        ویرایش
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
            {!rules.length && (
              <tr>
                <td colSpan={canWrite ? 8 : 7}>
                  <div className="table-empty">روش ارسالی ثبت نشده است.</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
