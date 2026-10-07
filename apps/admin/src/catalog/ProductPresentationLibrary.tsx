import { useEffect, useMemo, useState } from 'react';
import { CommerceError, type components } from '@daromarket/api-client';
import type { ProductPresentationIconKey } from '@daromarket/api-contracts';
import { PRODUCT_PRESENTATION_ICON_OPTIONS } from './presentation-icon-options.js';
import { api } from '../api.js';
import { ActionForm, errorText } from '../forms/ActionForm.js';
import { ProductPresentationIcon } from './ProductPresentationIcon.js';

type S = components['schemas'];
type Definition = S['ProductPresentationDefinitionView'];
type Kind = S['ProductPresentationDefinitionKind'];

const kindLabels: Record<Kind, string> = {
  tag: 'تگ محصول',
  fact: 'لیبل مشخصات کلیدی',
  marketing_label: 'لیبل بازاریابی',
};

const kindHelp: Record<Kind, string> = {
  tag: 'برای ویژگی‌های قابل اسکن مثل فاقد سولفات، آبرسان یا مناسب کودک.',
  fact: 'عنوان مشخصه‌های مقداردار مثل حجم، وزن، کشور سازنده یا نوع مو.',
  marketing_label: 'برای پیام‌های merchandising مثل پرفروش، جدید یا منتخب دارومارکت.',
};

const iconCategoryLabels: Record<string, string> = {
  general: 'عمومی و مشخصات',
  health: 'دارویی و سلامت',
  care: 'آرایشی و مراقبتی',
  nutrition: 'تغذیه و کودک',
  marketing: 'بازاریابی',
};

function field(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

function presentationErrorText(reason: unknown) {
  return reason instanceof CommerceError
    ? errorText(reason)
    : 'ارتباط برقرار نشد؛ دوباره تلاش کنید.';
}

function IconPicker({
  name,
  defaultValue = 'circle-check',
}: {
  name: string;
  defaultValue?: ProductPresentationIconKey;
}) {
  return (
    <div className="presentation-icon-picker">
      {(['general', 'health', 'care', 'nutrition', 'marketing'] as const).map((category) => (
        <fieldset key={category}>
          <legend>{iconCategoryLabels[category] ?? category}</legend>
          <div className="presentation-icon-picker__grid">
            {PRODUCT_PRESENTATION_ICON_OPTIONS.filter((item) => item.category === category).map(
              (item) => (
                <label className="presentation-icon-option" key={item.key} title={item.label}>
                  <input
                    type="radio"
                    name={name}
                    value={item.key}
                    defaultChecked={item.key === defaultValue}
                    required
                  />
                  <ProductPresentationIcon iconKey={item.key} />
                  <span>{item.label}</span>
                </label>
              ),
            )}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

export function ProductPresentationLibrary({ capabilities }: { capabilities: string[] }) {
  const [items, setItems] = useState<Definition[]>([]);
  const [kind, setKind] = useState<Kind>('tag');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const canManage = capabilities.includes('catalog.product.update');

  async function refresh() {
    const result = await api.call('admin.catalog-presentation.list', {
      query: { kind },
    });
    setItems(result.items);
  }

  useEffect(() => {
    void refresh().catch((reason: unknown) => setError(presentationErrorText(reason)));
  }, [kind]);

  const active = useMemo(() => items.filter((item) => item.status === 'active'), [items]);
  const inactive = useMemo(() => items.filter((item) => item.status === 'inactive'), [items]);

  return (
    <div className="presentation-library">
      <header className="page-header">
        <div>
          <p className="breadcrumb">محصولات / تگ‌ها و لیبل‌ها</p>
          <h1>کتابخانه تگ‌ها، مشخصات و لیبل‌های محصول</h1>
          <p>
            تعریف‌های reusable این بخش هنگام ایجاد و ویرایش محصول انتخاب می‌شوند. داروتایم مستقل و
            متعلق به Promotion Domain باقی می‌ماند.
          </p>
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}
      {message && <div className="success-banner">{message}</div>}

      <nav className="section-nav" aria-label="نوع تعریف">
        {(Object.keys(kindLabels) as Kind[]).map((value) => (
          <button
            type="button"
            className={kind === value ? 'is-active' : undefined}
            onClick={() => {
              setKind(value);
              setMessage('');
            }}
            key={value}
          >
            {kindLabels[value]}
          </button>
        ))}
      </nav>

      <section className="editor-section">
        <div className="editor-section__heading">
          <div>
            <h2>تعریف جدید {kindLabels[kind]}</h2>
            <p>{kindHelp[kind]}</p>
          </div>
        </div>

        {canManage ? (
          <ActionForm
            label="ایجاد تعریف"
            action={async (data) => {
              setError('');
              setMessage('');
              await api.call('admin.catalog-presentation.create', {
                body: {
                  kind,
                  code: field(data, 'code'),
                  name: field(data, 'name'),
                  iconKey: field(data, 'iconKey') as ProductPresentationIconKey,
                  valueMode: field(data, 'valueMode') as S['ProductPresentationValueMode'],
                },
              });
              setMessage('تعریف جدید با موفقیت ایجاد شد.');
              await refresh();
            }}
          >
            <div className="form-grid">
              <label>
                عنوان نمایشی
                <input name="name" required maxLength={80} placeholder="مثلاً حجم" />
              </label>
              <label>
                کد ثابت
                <input
                  name="code"
                  required
                  maxLength={80}
                  dir="ltr"
                  pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                  placeholder="volume"
                />
              </label>
              <label>
                نوع مقدار
                <select name="valueMode" defaultValue={kind === 'fact' ? 'text' : 'none'} required>
                  <option value="none">بدون مقدار؛ خود لیبل نمایش داده شود</option>
                  <option value="text">دارای مقدار متنی روی هر محصول</option>
                </select>
              </label>
            </div>
            <div>
              <b className="form-section-label">انتخاب آیکون</b>
              <IconPicker name="iconKey" />
            </div>
          </ActionForm>
        ) : (
          <p className="muted">برای ساخت یا ویرایش تعریف‌ها به دسترسی Product Update نیاز است.</p>
        )}
      </section>

      <section className="editor-section">
        <div className="editor-section__heading">
          <div>
            <h2>تعریف‌های {kindLabels[kind]}</h2>
            <p>
              {active.length} فعال · {inactive.length} غیرفعال
            </p>
          </div>
        </div>

        <div className="presentation-library__list">
          {items.map((item) => (
            <article
              className={
                item.status === 'active'
                  ? 'presentation-library-row'
                  : 'presentation-library-row is-inactive'
              }
              key={item.id}
            >
              <span className="presentation-library-row__icon">
                <ProductPresentationIcon iconKey={item.iconKey} />
              </span>
              <div className="presentation-library-row__identity">
                <b>{item.name}</b>
                <code>{item.code}</code>
              </div>
              <div className="presentation-library-row__meta">
                <span>{item.valueMode === 'text' ? 'مقداردار' : 'بدون مقدار'}</span>
                <span>{item.status === 'active' ? 'فعال' : 'غیرفعال'}</span>
              </div>
              {canManage && (
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={() => {
                    setError('');
                    setMessage('');
                    void api
                      .call('admin.catalog-presentation.update', {
                        params: { id: item.id },
                        version: item.version,
                        body: { status: item.status === 'active' ? 'inactive' : 'active' },
                      })
                      .then(
                        async () => {
                          setMessage(
                            item.status === 'active'
                              ? 'تعریف غیرفعال شد.'
                              : 'تعریف دوباره فعال شد.',
                          );
                          await refresh();
                        },
                        (reason: unknown) => setError(presentationErrorText(reason)),
                      );
                  }}
                >
                  {item.status === 'active' ? 'غیرفعال کردن' : 'فعال کردن'}
                </button>
              )}
            </article>
          ))}
          {items.length === 0 && <p className="empty-state">تعریفی در این گروه وجود ندارد.</p>}
        </div>
      </section>
    </div>
  );
}
