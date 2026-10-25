import type { components } from '@daromarket/api-client';

type S = components['schemas'];
export type SectionBackground = Pick<
  S['MerchandisingLandingAdmin'],
  'backgroundType' | 'backgroundColor' | 'gradientFrom' | 'gradientTo' | 'gradientAngle'
>;

export function SectionBackgroundPicker({
  value,
  onChange,
  title = 'پس‌زمینه لندینگ',
  previewLabel = 'Landing Section',
}: {
  value: SectionBackground;
  onChange: (value: SectionBackground) => void;
  title?: string;
  previewLabel?: string;
}) {
  const patch = (partial: Partial<SectionBackground>) => onChange({ ...value, ...partial });
  const visual =
    value.backgroundType === 'solid'
      ? value.backgroundColor
      : value.backgroundType === 'linear_gradient' && value.gradientFrom && value.gradientTo
        ? `linear-gradient(${value.gradientAngle}deg, ${value.gradientFrom}, ${value.gradientTo})`
        : value.backgroundType === 'radial_gradient' && value.gradientFrom && value.gradientTo
          ? `radial-gradient(circle, ${value.gradientFrom}, ${value.gradientTo})`
          : 'transparent';
  const ColorInput = ({
    label,
    field,
    fallback,
  }: {
    label: string;
    field: 'backgroundColor' | 'gradientFrom' | 'gradientTo';
    fallback: string;
  }) => (
    <label>
      {label}
      <div className="collection-color-field">
        <input
          type="color"
          aria-label={label + ' (انتخاب رنگ)'}
          value={value[field] && /^#[0-9a-fA-F]{6}$/.test(value[field]) ? value[field] : fallback}
          onChange={(event) => patch({ [field]: event.target.value })}
        />
        <input
          type="text"
          dir="ltr"
          aria-label={label + ' (HEX)'}
          value={value[field] ?? ''}
          pattern="^#[0-9a-fA-F]{6}$"
          onChange={(event) => patch({ [field]: event.target.value })}
        />
      </div>
    </label>
  );
  return (
    <section className="editor-section">
      <h2>{title}</h2>
      <div className="form-grid">
        <label>
          نوع پس‌زمینه
          <select
            value={value.backgroundType}
            onChange={(event) => {
              const backgroundType = event.target.value as SectionBackground['backgroundType'];
              patch({
                backgroundType,
                ...(backgroundType === 'solid' && !value.backgroundColor
                  ? { backgroundColor: '#f3f4f6' }
                  : {}),
                ...(backgroundType === 'linear_gradient' || backgroundType === 'radial_gradient'
                  ? {
                      gradientFrom: value.gradientFrom ?? '#f3f4f6',
                      gradientTo: value.gradientTo ?? '#e5e7eb',
                    }
                  : {}),
              });
            }}
          >
            <option value="none">بدون رنگ</option>
            <option value="solid">رنگ ساده</option>
            <option value="linear_gradient">گرادیانت خطی</option>
            <option value="radial_gradient">گرادیانت شعاعی</option>
          </select>
        </label>
        {value.backgroundType === 'solid' && (
          <ColorInput label="رنگ پس‌زمینه" field="backgroundColor" fallback="#f3f4f6" />
        )}
        {(value.backgroundType === 'linear_gradient' ||
          value.backgroundType === 'radial_gradient') && (
          <>
            <ColorInput label="رنگ شروع گرادیانت" field="gradientFrom" fallback="#f3f4f6" />
            <ColorInput label="رنگ پایان گرادیانت" field="gradientTo" fallback="#e5e7eb" />
          </>
        )}
        {value.backgroundType === 'linear_gradient' && (
          <label>
            زاویه گرادیانت
            <input
              type="number"
              min="0"
              max="360"
              value={value.gradientAngle}
              onChange={(event) => patch({ gradientAngle: Number(event.target.value) })}
            />
          </label>
        )}
      </div>
      <div className="collection-color-preview">
        <div className="collection-color-preview__label">
          <strong>پیش‌نمایش رنگ</strong>
          <span>{value.backgroundType === 'none' ? 'بدون پس‌زمینه' : previewLabel}</span>
        </div>
        <div
          className="collection-color-preview__surface"
          style={{ background: visual ?? 'transparent' }}
        >
          <span>{previewLabel}</span>
        </div>
      </div>
    </section>
  );
}
