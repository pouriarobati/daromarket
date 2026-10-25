import { useEffect, useState } from 'react';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { adminErrorText } from '../errors/admin-errors.js';
import { adminMediaUrl } from '../media-url.js';
import { formText } from '../form.js';
import { AdminFileInput, StatusBadge, uploadReadyMedia } from '../merchandising/AdminUi.js';

type S = components['schemas'];
type Rule = S['ShippingRuleView'];
type ProviderService = S['ShippingProviderServiceView'];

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
  const url = [...media.derivatives].sort((a, b) => b.width - a.width)[0]?.url;
  return url ? adminMediaUrl(url) : null;
}

function ShippingMethodIcon({ media }: { media: S['MediaView'] | null }) {
  const url = mediaPreview(media);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <span className="shipping-admin__icon-shell">
      {url && failedUrl !== url ? (
        <img src={url} alt="" onError={() => setFailedUrl(url)} />
      ) : (
        <span aria-hidden="true">🚚</span>
      )}
    </span>
  );
}

export function ShippingAdmin({ capabilities }: { capabilities: string[] }) {
  const [rules, setRules] = useState<Rule[]>([]);
  const [rulesPage, setRulesPage] = useState(1);
  const [services, setServices] = useState<ProviderService[]>([]);
  const [serviceBusy, setServiceBusy] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [editing, setEditing] = useState<Rule | null>(null);
  const [pricingMode, setPricingMode] = useState<'static' | 'provider'>('static');
  const [providerServiceCode, setProviderServiceCode] = useState<'post' | 'tipax'>('post');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const canWrite = capabilities.includes('order.transition');
  const canUpload = capabilities.includes('media.upload') && capabilities.includes('media.manage');
  const rulesPerPage = 10;
  const totalPages = Math.max(1, Math.ceil(rules.length / rulesPerPage));
  const currentPage = Math.min(rulesPage, totalPages);
  const visibleRules = rules.slice((currentPage - 1) * rulesPerPage, currentPage * rulesPerPage);
  const countFa = (value: number) => value.toLocaleString('fa-IR');

  function openAdvancedEditor(rule: Rule) {
    setShowAdvanced(true);
    setEditing(rule);
    setPricingMode(rule.pricingMode);
    setProviderServiceCode(rule.providerServiceCode ?? 'post');
    setError('');
    setMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function load() {
    const [rulePage, servicePage] = await Promise.all([
      api.call('admin.shipping.rule.list'),
      api.call('admin.shipping.provider-service.list'),
    ]);
    setRules(rulePage.items);
    setServices(servicePage.items);
  }

  async function toggleService(service: ProviderService) {
    if (!canWrite || serviceBusy) return;
    const key = service.providerCode + ':' + service.serviceCode;
    setServiceBusy(key);
    setError('');
    setMessage('');
    try {
      const updated = await api.call('admin.shipping.provider-service.status', {
        params: { id: key },
        body: { status: service.status === 'active' ? 'inactive' : 'active' },
      });
      setServices((items) =>
        items.map((item) =>
          item.providerCode === updated.providerCode && item.serviceCode === updated.serviceCode
            ? updated
            : item,
        ),
      );
      setMessage(
        updated.status === 'active'
          ? updated.displayName + ' فعال شد.'
          : updated.displayName + ' غیرفعال شد.',
      );
    } catch (failure) {
      setError('تغییر وضعیت سرویس ارسال: ' + adminErrorText(failure));
    } finally {
      setServiceBusy('');
    }
  }

  useEffect(() => {
    void load().catch((failure) => setError('دریافت تنظیمات ارسال: ' + adminErrorText(failure)));
  }, []);

  const existingIcon = editing ? mediaPreview(editing.methodIcon) : null;

  return (
    <div className="shipping-admin">
      <div className="page-header">
        <div>
          <h1>ارسال و تحویل</h1>
          <p>
            وضعیت سرویس‌های ارسال را مدیریت کنید. هزینه سرویس‌های متصل در Checkout از Tapin استعلام
            می‌شود؛ تنظیمات فنی موجود در بخش پیشرفته قرار دارند.
          </p>
        </div>
        {canWrite && showAdvanced && editing && (
          <button
            type="button"
            className="button"
            onClick={() => {
              setEditing(null);
              setPricingMode('static');
              setProviderServiceCode('post');
            }}
          >
            افزودن روش جدید
          </button>
        )}
      </div>

      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      <section className="shipping-services" aria-labelledby="shipping-services-title">
        <div className="shipping-services__heading">
          <div>
            <h2 id="shipping-services-title">سرویس‌های ارسال</h2>
            <p>
              فعال یا غیرفعال بودن سرویس در این بخش، دسترسی آن را در Checkout کنترل می‌کند. برای
              روش‌های متصل، قیمت به‌صورت لحظه‌ای از Tapin استعلام می‌شود؛ محدوده‌ها و تنظیمات تکمیلی
              موجود هنوز به پیکربندی داخلی وابسته‌اند.
            </p>
          </div>
          <span className="shipping-services__provider-count">
            {services
              .filter((service) => service.status === 'active')
              .length.toLocaleString('fa-IR')}{' '}
            سرویس فعال
          </span>
        </div>
        <div className="shipping-services__grid">
          {services.map((service) => {
            const key = service.providerCode + ':' + service.serviceCode;
            const active = service.status === 'active';
            const isBusy = serviceBusy === key;
            const configuredRuleCount = rules.filter(
              (rule) =>
                rule.pricingMode === 'provider' &&
                rule.providerCode === service.providerCode &&
                rule.providerServiceCode === service.serviceCode &&
                rule.status === 'active',
            ).length;
            return (
              <article className="shipping-service-card" key={key}>
                <div className="shipping-service-card__identity">
                  <span className="shipping-service-card__mark" aria-hidden="true">
                    {service.serviceCode === 'tipax' ? 'T' : 'P'}
                  </span>
                  <div>
                    <span className="shipping-service-card__provider">Tapin</span>
                    <h3>{service.displayName}</h3>
                  </div>
                </div>
                <p>{service.description || '—'}</p>
                <p className="shipping-service-card__readiness">
                  {configuredRuleCount
                    ? `${configuredRuleCount.toLocaleString('fa-IR')} قانون فعال داخلی · هزینه از Tapin`
                    : 'قانون فعال داخلی برای این سرویس تعریف نشده است؛ فعال‌سازی به‌تنهایی آن را به Checkout اضافه نمی‌کند.'}
                </p>
                <div className="shipping-service-card__footer">
                  <StatusBadge status={service.status} />
                  <button
                    type="button"
                    className={'shipping-service-toggle' + (active ? ' is-active' : '')}
                    role="switch"
                    aria-checked={active}
                    aria-label={(active ? 'غیرفعال کردن ' : 'فعال کردن ') + service.displayName}
                    disabled={!canWrite || Boolean(serviceBusy)}
                    onClick={() => void toggleService(service)}
                  >
                    <span aria-hidden="true" />
                    {isBusy ? 'در حال ذخیره…' : active ? 'فعال' : 'غیرفعال'}
                  </button>
                </div>
              </article>
            );
          })}
          {!services.length && (
            <div className="table-empty">سرویس ارسالی برای مدیریت ثبت نشده است.</div>
          )}
        </div>
      </section>

      <section className="shipping-rules" aria-labelledby="shipping-rules-title">
        <div className="shipping-services__heading">
          <div>
            <h2 id="shipping-rules-title">اطلاعات فنی روش‌های ارسال</h2>
            <p>
              نمایش وضعیت Zone و تعرفه‌های داخلی. ویرایش فنی فقط در صورت نیاز در بخش پیشرفته در
              دسترس است.
            </p>
          </div>
          {canWrite && (
            <button
              type="button"
              className="button"
              aria-expanded={showAdvanced}
              aria-controls={showAdvanced ? 'shipping-advanced-editor' : undefined}
              onClick={() => {
                setShowAdvanced((visible) => !visible);
                setEditing(null);
                setPricingMode('static');
                setProviderServiceCode('post');
              }}
            >
              {showAdvanced ? 'بستن تنظیمات پیشرفته' : 'تنظیمات فنی پیشرفته'}
            </button>
          )}
        </div>
      </section>

      {canWrite && showAdvanced && (
        <form
          id="shipping-advanced-editor"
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
                amountIrr =
                  pricingMode === 'provider' ? '0' : irrFromToman(formText(form, 'amountToman'));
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
                  pricingMode,
                  providerCode: pricingMode === 'provider' ? 'tapin' : null,
                  providerServiceCode: pricingMode === 'provider' ? providerServiceCode : null,
                  tapinOrderType:
                    pricingMode === 'provider' && providerServiceCode === 'post'
                      ? (Number(formText(form, 'tapinOrderType')) as 0 | 1 | 3)
                      : null,
                  tapinBoxId:
                    pricingMode === 'provider' && providerServiceCode === 'post'
                      ? Number(formText(form, 'tapinBoxId'))
                      : null,
                  tapinPackageWeightG:
                    pricingMode === 'provider' && providerServiceCode === 'post'
                      ? Number(formText(form, 'tapinPackageWeightG'))
                      : null,
                  tapinRegisterType:
                    pricingMode === 'provider' && providerServiceCode === 'post'
                      ? (Number(formText(form, 'tapinRegisterType')) as 0 | 1 | 2)
                      : null,
                  tapinContentType:
                    pricingMode === 'provider' && providerServiceCode === 'post'
                      ? (Number(formText(form, 'tapinContentType')) as 1 | 2 | 3 | 4)
                      : null,
                  tapinPayType:
                    pricingMode === 'provider' && providerServiceCode === 'post'
                      ? (Number(formText(form, 'tapinPayType')) as 0 | 1 | 2 | 3)
                      : null,
                  tapinEmployeeCode:
                    pricingMode === 'provider' && providerServiceCode === 'post'
                      ? Number(formText(form, 'tapinEmployeeCode'))
                      : null,
                  tapinKioskId:
                    pricingMode === 'provider' &&
                    providerServiceCode === 'post' &&
                    formText(form, 'tapinKioskId')
                      ? Number(formText(form, 'tapinKioskId'))
                      : null,
                  tipaxProductTypeId:
                    pricingMode === 'provider' && providerServiceCode === 'tipax'
                      ? (Number(formText(form, 'tipaxProductTypeId')) as 1 | 2 | 3 | 4)
                      : null,
                  tipaxPaymentType:
                    pricingMode === 'provider' && providerServiceCode === 'tipax'
                      ? (Number(formText(form, 'tipaxPaymentType')) as 10 | 20)
                      : null,
                  tipaxServiceType:
                    pricingMode === 'provider' && providerServiceCode === 'tipax'
                      ? (Number(formText(form, 'tipaxServiceType')) as 2 | 7)
                      : null,
                  tipaxDeliveryType:
                    pricingMode === 'provider' && providerServiceCode === 'tipax'
                      ? (Number(formText(form, 'tipaxDeliveryType')) as 10 | 20)
                      : null,
                  tipaxPickupType:
                    pricingMode === 'provider' && providerServiceCode === 'tipax'
                      ? (Number(formText(form, 'tipaxPickupType')) as 10 | 20)
                      : null,
                  tipaxRegisterType:
                    pricingMode === 'provider' && providerServiceCode === 'tipax'
                      ? (Number(formText(form, 'tipaxRegisterType')) as 0 | 2)
                      : null,
                  tipaxPackageWeightG:
                    pricingMode === 'provider' && providerServiceCode === 'tipax'
                      ? Number(formText(form, 'tipaxPackageWeightG'))
                      : null,
                  tipaxLengthCm:
                    pricingMode === 'provider' && providerServiceCode === 'tipax'
                      ? Number(formText(form, 'tipaxLengthCm'))
                      : null,
                  tipaxWidthCm:
                    pricingMode === 'provider' && providerServiceCode === 'tipax'
                      ? Number(formText(form, 'tipaxWidthCm'))
                      : null,
                  tipaxHeightCm:
                    pricingMode === 'provider' && providerServiceCode === 'tipax'
                      ? Number(formText(form, 'tipaxHeightCm'))
                      : null,
                  tipaxEnableLabelPrivacy:
                    pricingMode === 'provider' && providerServiceCode === 'tipax'
                      ? form.get('tipaxEnableLabelPrivacy') === 'on'
                      : null,
                },
              });

              const wasEditing = Boolean(editing);
              await load();
              setEditing(null);
              setPricingMode('static');
              setProviderServiceCode('post');
              formElement.reset();
              setMessage(wasEditing ? 'روش ارسال به‌روزرسانی شد.' : 'روش ارسال ذخیره شد.');
            })().catch((reason: unknown) => {
              if (
                reason instanceof Error &&
                (reason.message === 'money' || reason.message === 'invalid-money')
              ) {
                setError('مقادیر مالی باید عدد صحیح تومان باشند.');
              } else if (reason instanceof Error && reason.message === 'media-permission') {
                setError('برای بارگذاری آیکون دسترسی Media لازم است.');
              } else {
                setError('ذخیره روش ارسال: ' + adminErrorText(reason));
              }
            });
          }}
        >
          <div className="shipping-admin__form-heading">
            <div>
              <h2>{editing ? 'ویرایش پیکربندی فنی' : 'پیکربندی فنی روش ارسال'}</h2>
              <p>
                مشخصات نمایشی روی روش ارسال ذخیره می‌شود؛ هزینه می‌تواند ثابت باشد یا در لحظه
                Checkout از Tapin استعلام شود.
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
              نحوه محاسبه هزینه
              <select
                name="pricingMode"
                value={pricingMode}
                onChange={(event) => setPricingMode(event.target.value as 'static' | 'provider')}
              >
                <option value="static">هزینه ثابت از پنل</option>
                <option value="provider">استعلام آنلاین از سرویس حمل‌ونقل</option>
              </select>
            </label>
            {pricingMode === 'provider' && (
              <label>
                سرویس حمل‌ونقل
                <select
                  name="providerServiceCode"
                  value={providerServiceCode}
                  onChange={(event) =>
                    setProviderServiceCode(event.target.value as 'post' | 'tipax')
                  }
                >
                  <option value="post">پست از طریق Tapin</option>
                  <option value="tipax">تیپاکس از طریق Tapin</option>
                </select>
              </label>
            )}
            <label>
              هزینه ثابت (تومان)
              <input
                name="amountToman"
                required={pricingMode === 'static'}
                disabled={pricingMode === 'provider'}
                inputMode="numeric"
                pattern="[0-9]+"
                defaultValue={tomanInput(editing?.amountIrr)}
                placeholder={pricingMode === 'provider' ? 'از سرویس انتخاب‌شده استعلام می‌شود' : ''}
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

          {pricingMode === 'provider' && providerServiceCode === 'post' && (
            <fieldset className="shipping-admin__provider">
              <legend>تنظیمات پست Tapin</legend>
              <p>
                این تنظیمات مخصوص سرویس پست Tapin است. هزینه نهایی هنگام Checkout از Tapin استعلام
                می‌شود و وزن محصولات از SKU به‌همراه وزن بسته‌بندی ارسال می‌شود.
              </p>
              <div className="form-grid">
                <label>
                  سرویس پستی
                  <select
                    name="tapinOrderType"
                    required
                    defaultValue={String(editing?.tapinOrderType ?? 1)}
                  >
                    <option value="0">سفارشی</option>
                    <option value="1">پیشتاز</option>
                    <option value="3">ویژه</option>
                  </select>
                </label>
                <label>
                  شناسه بسته Tapin
                  <input
                    name="tapinBoxId"
                    type="number"
                    min={1}
                    required
                    defaultValue={editing?.tapinBoxId ?? ''}
                  />
                </label>
                <label>
                  وزن بسته‌بندی (گرم)
                  <input
                    name="tapinPackageWeightG"
                    type="number"
                    min={0}
                    required
                    defaultValue={editing?.tapinPackageWeightG ?? 0}
                  />
                </label>
                <label>
                  حالت ثبت سفارش
                  <select
                    name="tapinRegisterType"
                    required
                    defaultValue={String(editing?.tapinRegisterType ?? 1)}
                  >
                    <option value="0">بدون بارکد</option>
                    <option value="1">بارکد / آماده پرینت</option>
                    <option value="2">بارکد / آماده ارسال</option>
                  </select>
                </label>
                <label>
                  نوع محتوا
                  <select
                    name="tapinContentType"
                    required
                    defaultValue={String(editing?.tapinContentType ?? 1)}
                  >
                    <option value="1">عادی</option>
                    <option value="2">شکستنی</option>
                    <option value="3">مایعات</option>
                    <option value="4">غیراستاندارد</option>
                  </select>
                </label>
                <label>
                  نوع پرداخت Tapin
                  <select
                    name="tapinPayType"
                    required
                    defaultValue={String(editing?.tapinPayType ?? 1)}
                  >
                    <option value="0">پرداخت در محل</option>
                    <option value="1">پرداخت آنلاین</option>
                    <option value="2">پس‌کرایه</option>
                    <option value="3">ارسال رایگان</option>
                  </select>
                </label>
                <label>
                  کد کارمند
                  <input
                    name="tapinEmployeeCode"
                    type="number"
                    required
                    defaultValue={editing?.tapinEmployeeCode ?? -1}
                  />
                </label>
                <label>
                  شناسه کیوسک (اختیاری)
                  <input
                    name="tapinKioskId"
                    type="number"
                    min={1}
                    defaultValue={editing?.tapinKioskId ?? ''}
                  />
                </label>
              </div>
            </fieldset>
          )}

          {pricingMode === 'provider' && providerServiceCode === 'tipax' && (
            <fieldset className="shipping-admin__provider">
              <legend>تنظیمات تیپاکس Tapin</legend>
              <p>
                تیپاکس با API v4 Tapin استعلام و ثبت می‌شود. وزن نهایی بسته باید بین ۱ تا ۶ کیلوگرم
                باشد؛ ابعاد پایه ۵×۵×۵ سانتی‌متر ارسال می‌شود.
              </p>
              <div className="form-grid">
                <label>
                  نوع کالا
                  <select
                    name="tipaxProductTypeId"
                    required
                    defaultValue={String(editing?.tipaxProductTypeId ?? 1)}
                  >
                    <option value="1">کالای عمومی / بسته</option>
                    <option value="2">اسناد بانکی / نامه</option>
                    <option value="3">عمومی / نامه</option>
                    <option value="4">مایعات یا شکستنی / بسته</option>
                  </select>
                </label>
                <label>
                  نوع پرداخت
                  <select
                    name="tipaxPaymentType"
                    required
                    defaultValue={String(editing?.tipaxPaymentType ?? 10)}
                  >
                    <option value="10">آنلاین / نقدی</option>
                    <option value="20">پس‌کرایه</option>
                  </select>
                </label>
                <label>
                  نوع سرویس
                  <select
                    name="tipaxServiceType"
                    required
                    defaultValue={String(editing?.tipaxServiceType ?? 2)}
                  >
                    <option value="2">بین‌شهری</option>
                    <option value="7">درون‌شهری</option>
                  </select>
                </label>
                <label>
                  تحویل مرسوله
                  <select
                    name="tipaxDeliveryType"
                    required
                    defaultValue={String(editing?.tipaxDeliveryType ?? 10)}
                  >
                    <option value="10">در محل گیرنده</option>
                    <option value="20">در نمایندگی</option>
                  </select>
                </label>
                <label>
                  جمع‌آوری مرسوله
                  <select
                    name="tipaxPickupType"
                    required
                    defaultValue={String(editing?.tipaxPickupType ?? 10)}
                  >
                    <option value="10">از محل فرستنده</option>
                    <option value="20">تحویل به نمایندگی</option>
                  </select>
                </label>
                <label>
                  حالت ثبت
                  <select
                    name="tipaxRegisterType"
                    required
                    defaultValue={String(editing?.tipaxRegisterType ?? 2)}
                  >
                    <option value="2">آماده ارسال</option>
                    <option value="0">تحت بررسی</option>
                  </select>
                </label>
                <label>
                  وزن بسته‌بندی (گرم)
                  <input
                    name="tipaxPackageWeightG"
                    type="number"
                    min={0}
                    max={5000}
                    required
                    defaultValue={editing?.tipaxPackageWeightG ?? 0}
                  />
                </label>
                {(['Length', 'Width', 'Height'] as const).map((dimension) => (
                  <label key={dimension}>
                    {dimension === 'Length' ? 'طول' : dimension === 'Width' ? 'عرض' : 'ارتفاع'} بسته
                    واقعی (سانتی‌متر)
                    <input
                      name={'tipax' + dimension + 'Cm'}
                      type="number"
                      min={5}
                      max={200}
                      step={1}
                      required
                      defaultValue={
                        editing?.[
                          ('tipax' + dimension + 'Cm') as
                            'tipaxLengthCm' | 'tipaxWidthCm' | 'tipaxHeightCm'
                        ] ?? ''
                      }
                    />
                  </label>
                ))}
                <label className="shipping-admin__tracking">
                  <input
                    name="tipaxEnableLabelPrivacy"
                    type="checkbox"
                    defaultChecked={editing?.tipaxEnableLabelPrivacy ?? false}
                  />
                  مخفی‌سازی اطلاعات حساس روی لیبل
                </label>
              </div>
            </fieldset>
          )}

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

      <p className="shipping-rules__count" role="status">
        {rules.length
          ? `نمایش ${countFa((currentPage - 1) * rulesPerPage + 1)} تا ${countFa(Math.min(currentPage * rulesPerPage, rules.length))} از ${countFa(rules.length)} قانون ارسال`
          : 'هنوز قانونی برای ارسال ثبت نشده است.'}
      </p>

      <div className="shipping-rules__mobile" role="list" aria-label="قوانین ارسال">
        {visibleRules.map((rule) => (
          <article
            className="shipping-rule-card"
            role="listitem"
            key={rule.rateId + ':' + rule.province + ':' + (rule.city ?? '')}
          >
            <div className="shipping-rule-card__header">
              <div className="shipping-admin__method-cell">
                <ShippingMethodIcon media={rule.methodIcon} />
                <div>
                  <h3>{rule.methodName}</h3>
                  <small dir="ltr">{rule.methodCode}</small>
                </div>
              </div>
              <StatusBadge status={rule.status} />
            </div>
            {rule.methodDescription && <p>{rule.methodDescription}</p>}
            <dl className="shipping-rule-card__details">
              <div>
                <dt>محدوده</dt>
                <dd>
                  {rule.zoneName} · {rule.province}
                  {rule.city ? ' / ' + rule.city : ' / همه شهرها'}
                </dd>
              </div>
              <div>
                <dt>هزینه ارسال</dt>
                <dd>
                  {rule.pricingMode === 'provider'
                    ? 'استعلام لحظه‌ای از Tapin'
                    : toman(rule.amountIrr)}
                </dd>
              </div>
              <div>
                <dt>ارسال رایگان از</dt>
                <dd>{toman(rule.freeOverIrr)}</dd>
              </div>
              <div>
                <dt>زمان تخمینی</dt>
                <dd>
                  {countFa(rule.etaMinDays)} تا {countFa(rule.etaMaxDays)} روز
                </dd>
              </div>
            </dl>
            {canWrite && showAdvanced && (
              <button type="button" className="button" onClick={() => openAdvancedEditor(rule)}>
                ویرایش فنی
              </button>
            )}
          </article>
        ))}
      </div>

      <div className="data-table-wrap shipping-rules__desktop">
        <table className="data-table">
          <thead>
            <tr>
              <th>روش</th>
              <th>توضیحات</th>
              <th>محدوده</th>
              <th>هزینه</th>
              <th>رایگان از</th>
              <th>زمان تخمینی</th>
              <th>وضعیت</th>
              {canWrite && <th>عملیات</th>}
            </tr>
          </thead>
          <tbody>
            {visibleRules.map((rule) => {
              return (
                <tr key={rule.rateId + ':' + rule.province + ':' + (rule.city ?? '')}>
                  <td>
                    <div className="shipping-admin__method-cell">
                      <ShippingMethodIcon media={rule.methodIcon} />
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
                  <td>
                    {rule.pricingMode === 'provider' ? (
                      <>
                        <strong>
                          {rule.providerServiceCode === 'tipax' ? 'تیپاکس Tapin' : 'پست Tapin'}
                        </strong>
                        <small>استعلام قیمت لحظه‌ای در Checkout</small>
                      </>
                    ) : (
                      toman(rule.amountIrr)
                    )}
                  </td>
                  <td>{toman(rule.freeOverIrr)}</td>
                  <td>
                    {rule.etaMinDays} تا {rule.etaMaxDays} روز
                  </td>
                  <td>
                    <StatusBadge status={rule.status} />
                  </td>
                  {canWrite && (
                    <td>
                      {showAdvanced ? (
                        <button
                          type="button"
                          className="button"
                          onClick={() => openAdvancedEditor(rule)}
                        >
                          ویرایش فنی
                        </button>
                      ) : (
                        <span className="muted">فقط در تنظیمات پیشرفته</span>
                      )}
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

      {totalPages > 1 && (
        <nav className="pagination shipping-rules__pagination" aria-label="صفحه‌بندی قوانین ارسال">
          <button
            type="button"
            className="button"
            disabled={currentPage === 1}
            onClick={() => setRulesPage(Math.max(1, currentPage - 1))}
          >
            صفحه قبل
          </button>
          <span>
            صفحه {countFa(currentPage)} از {countFa(totalPages)}
          </span>
          <button
            type="button"
            className="button"
            disabled={currentPage === totalPages}
            onClick={() => setRulesPage(Math.min(totalPages, currentPage + 1))}
          >
            صفحه بعد
          </button>
        </nav>
      )}
    </div>
  );
}
