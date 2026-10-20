import { useState } from 'react';
import type { components } from '@daromarket/api-client';
import { adminMediaUrl } from '../media-url.js';

type Home = components['schemas']['HomePageView'];
export function HomeContentPreview({ home }: { home: Home }) {
  const [mobile, setMobile] = useState(true);
  return (
    <section aria-label="پیش‌نمایش محتوای صفحه اصلی">
      <p>پیش‌نمایش محتوا و مقصدها؛ چیدمان نهایی را در فروشگاه بررسی کنید.</p>
      <div role="group" aria-label="اندازه پیش‌نمایش">
        <button type="button" aria-pressed={mobile} onClick={() => setMobile(true)}>
          موبایل
        </button>
        <button type="button" aria-pressed={!mobile} onClick={() => setMobile(false)}>
          دسکتاپ
        </button>
      </div>
      <div style={{ width: mobile ? 390 : 1120, maxWidth: '100%', marginInline: 'auto' }}>
        {!home.sections.length && <p role="status">هیچ بخش فعالی برای نمایش وجود ندارد.</p>}
        {home.sections.map((section, index) => {
          const count =
            section.products.length +
            section.banners.length +
            section.landings.length +
            section.brands.length +
            section.categories.length +
            section.articles.length;
          return (
            <article className="template-section-card" key={index}>
              <h3>{section.title ?? 'بخش ' + (index + 1)}</h3>
              {!count && (
                <p role="status">
                  این بخش در فروشگاه خالی است؛ منابع و وضعیت انتشار را بررسی کنید.
                </p>
              )}
              {section.banners.map((banner) => {
                const wide = banner.media.derivatives.find(
                  (item) => item.profile === 'home-wide-jpeg-640',
                );
                const selected = wide ?? banner.media.derivatives[0];
                return (
                  <div key={banner.id}>
                    <img
                      src={selected ? adminMediaUrl(selected.url) : undefined}
                      alt={banner.media.alt}
                      style={{
                        width: '100%',
                        aspectRatio: selected
                          ? `${selected.width} / ${selected.height}`
                          : banner.ratio.replace(':', '/'),
                        objectFit: 'cover',
                      }}
                    />
                    <p>{banner.targetPath ?? 'بنر بدون لینک'}</p>
                  </div>
                );
              })}
              <ul>
                {section.products.map((product) => (
                  <li key={product.id}>
                    {product.title} — {product.path}
                    {product.offer?.cartEligible !== true && (
                      <strong> · قابل افزودن به سبد نیست</strong>
                    )}
                  </li>
                ))}
              </ul>
              <ul>
                {[...section.brands, ...section.categories].map((item) => (
                  <li key={item.id}>
                    {item.name} — {item.path}
                  </li>
                ))}
              </ul>
              <ul>
                {section.landings.map((item) => (
                  <li key={item.id}>
                    {item.title} — {item.targetPath}
                  </li>
                ))}
              </ul>
              <ul>
                {section.articles.map((article) => (
                  <li key={article.id}>
                    {article.title} — {article.path}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </section>
  );
}
