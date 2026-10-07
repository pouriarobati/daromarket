import type { components } from '@daromarket/api-client';
import { ProductPresentationIcon } from './ProductPresentationIcon.js';

type S = components['schemas'];
type QuickView = S['ProductQuickViewPresentation'];

export function ProductQuickViewPreview({
  title,
  subtitle,
  category,
  subcategory,
  brand,
  priceToman,
  quickView,
}: {
  title: string;
  subtitle: string;
  category: string;
  subcategory: string;
  brand: string;
  priceToman: string;
  quickView: QuickView;
}) {
  const crumbs = [category, subcategory, brand].filter(Boolean);
  const subtitleLines = subtitle
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const formattedPrice =
    priceToman && /^[0-9]+$/.test(priceToman)
      ? new Intl.NumberFormat('fa-IR').format(BigInt(priceToman)) + ' تومان'
      : 'قیمت';

  return (
    <aside className="quick-pdp-admin-preview" aria-label="پیش‌نمایش کوییک پی‌دی‌پی">
      <div className="quick-pdp-admin-preview__heading">
        <div>
          <h3>پیش‌نمایش کوییک PDP</h3>
          <p>پیش‌نمایش موبایل؛ تصویر واقعی پس از آپلود رسانه نمایش داده می‌شود.</p>
        </div>
        <span>Mobile</span>
      </div>

      <div className="quick-pdp-admin-preview__phone">
        <div className="quick-pdp-admin-preview__handle" />
        <div className="quick-pdp-admin-preview__image">تصویر محصول</div>

        <div className="quick-pdp-admin-preview__body">
          {crumbs.length > 0 && (
            <p className="quick-pdp-admin-preview__breadcrumb">{crumbs.join('  ‹  ')}</p>
          )}

          <strong className="quick-pdp-admin-preview__title">{title || 'عنوان محصول'}</strong>

          {subtitleLines.length > 0 && (
            <div className="quick-pdp-admin-preview__subtitle">
              {subtitleLines.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </div>
          )}

          {quickView.labels.length > 0 && (
            <div className="quick-pdp-admin-preview__labels">
              {quickView.labels.map((item) => (
                <span key={item.definitionId ?? item.label}>
                  <ProductPresentationIcon iconKey={item.iconKey} />
                  {item.label}
                  {item.value && <>: {item.value}</>}
                </span>
              ))}
            </div>
          )}

          {quickView.tags.length > 0 && (
            <div className="quick-pdp-admin-preview__tags">
              {quickView.tags.map((item) => (
                <span key={item.definitionId ?? item.label}>
                  <ProductPresentationIcon iconKey={item.iconKey} />
                  {item.label}
                  {item.value && <>: {item.value}</>}
                </span>
              ))}
            </div>
          )}

          {quickView.facts.length > 0 && (
            <dl className="quick-pdp-admin-preview__facts">
              {quickView.facts.map((fact) => (
                <div key={fact.definitionId ?? fact.label}>
                  <dt>
                    <ProductPresentationIcon iconKey={fact.iconKey} />
                    {fact.label}
                  </dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {quickView.benefits.length > 0 && (
            <div className="quick-pdp-admin-preview__benefits">
              <b>ویژگی‌ها و مزایا</b>
              {quickView.benefits.map((item) => (
                <span key={item}>• {item}</span>
              ))}
            </div>
          )}
        </div>

        <div className="quick-pdp-admin-preview__footer">
          <b>{formattedPrice}</b>
          <span>جزئیات بیشتر</span>
          <strong>افزودن به سبد</strong>
        </div>
      </div>
    </aside>
  );
}
