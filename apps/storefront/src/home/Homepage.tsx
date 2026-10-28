import type { CSSProperties } from 'react';
import type { components } from '@daromarket/api-client';
import { ResponsiveMedia } from '../ui/ResponsiveMedia.tsx';
import { HeroCarousel } from './HeroCarousel.tsx';
import { ProductCard } from '../product-discovery/ProductCard.tsx';
import { ArticleCard } from '../content/ArticleCard.tsx';

type S = components['schemas'];
type HomePageView = S['HomePageView'];
type HomeSection = S['HomeSectionView'];
// CSS card geometry: 320-639px uses a two-card mobile rail, >=640px a fixed 200-248px card.
const HOME_PRODUCT_IMAGE_SIZES =
  '(min-width: 90rem) 214px, (min-width: 80rem) calc(18vw - 34px), (min-width: 40rem) 166px, calc(50vw - 36px)';
function externalLinkAttributes(path: string, openInNewTab?: boolean) {
  return path.startsWith('https://') && openInNewTab
    ? { target: '_blank', rel: 'noopener noreferrer' }
    : {};
}
function visualBackground(
  visual: S['ProductCollectionVisual'] | S['LandingItemBackground'] | null | undefined,
) {
  if (visual?.backgroundType === 'solid') return visual.backgroundColor ?? undefined;
  if (!visual?.gradientFrom || !visual.gradientTo) return undefined;
  if (visual.backgroundType === 'linear_gradient')
    return `linear-gradient(${visual.gradientAngle}deg, ${visual.gradientFrom}, ${visual.gradientTo})`;
  if (visual.backgroundType === 'radial_gradient')
    return `radial-gradient(circle, ${visual.gradientFrom}, ${visual.gradientTo})`;
  return undefined;
}
function sourceArtwork(media: S['MediaView']): S['MediaView'] {
  const originals = media.derivatives.filter((item) => item.profile.startsWith('home-wide-'));
  return originals.length ? { ...media, derivatives: originals } : media;
}
function SectionHeading({ section }: { section: HomeSection }) {
  return section.title ? (
    <header className="home-section__heading">
      <h2>{section.title}</h2>
      {section.collectionPath && (
        <a className="home-section__all" href={section.collectionPath}>
          مشاهده همه
        </a>
      )}
    </header>
  ) : null;
}

function BannerSection({ section, primary }: { section: HomeSection; primary: boolean }) {
  if (!section.banners.length) return null;
  const single = section.sectionType === 'mega_banner' || section.sectionType === 'banner';
  const banners = section.banners.map((banner, index) => {
    // Preserve the source banner's landscape composition; product-media profiles are square.
    const wideDerivatives = banner.media.derivatives.filter((asset) =>
      asset.profile.startsWith('home-wide-'),
    );
    const mobileArtwork = banner.mobileMedia ? sourceArtwork(banner.mobileMedia) : null;
    const mobileDerivative = mobileArtwork?.derivatives.find(
      (item) => item.width > 0 && item.height > 0,
    );
    const visual = (
      <ResponsiveMedia
        media={
          wideDerivatives.length ? { ...banner.media, derivatives: wideDerivatives } : banner.media
        }
        primary={primary && index === 0}
        mobileMedia={mobileArtwork}
        sizes={
          section.sectionType === 'mega_banner'
            ? '(min-width: 48rem) 43.75rem, calc(100vw - 2.5rem)'
            : single
              ? '(min-width: 90rem) 86rem, calc(100vw - 2rem)'
              : '(max-width: 39.99rem) calc(100vw - 2rem), (min-width: 90rem) 42rem, calc(50vw - 1.5rem)'
        }
      />
    );
    const ratioClass = 'home-banner home-banner--ratio-' + banner.ratio.replace(':', '-');
    // The configured banner ratio defines the frame; responsive images crop within it.
    const sourceAspect = {
      '--desktop-banner-ratio': banner.ratio.replace(':', ' / '),
      '--mobile-banner-ratio': mobileDerivative
        ? `${mobileDerivative.width} / ${mobileDerivative.height}`
        : banner.ratio.replace(':', ' / '),
    } as CSSProperties;
    return banner.targetPath ? (
      <a
        className={ratioClass}
        href={banner.targetPath}
        {...externalLinkAttributes(banner.targetPath, banner.openInNewTab)}
        aria-label={banner.title || banner.media.alt || 'مشاهده پیشنهاد'}
        key={banner.id}
        data-analytics-impression="promotion_impression"
        data-analytics-click="promotion_click"
        data-analytics-resource-id={banner.id}
        data-analytics-position={index}
        data-analytics-context={section.sectionType}
      >
        <div className="home-banner__media" style={sourceAspect}>
          {visual}
        </div>
        {banner.title && (
          <span className="home-banner__caption">{banner.title} — مشاهده پیشنهاد</span>
        )}
      </a>
    ) : (
      <div
        className={ratioClass}
        key={banner.id}
        data-analytics-impression="promotion_impression"
        data-analytics-resource-id={banner.id}
        data-analytics-position={index}
        data-analytics-context={section.sectionType}
      >
        <div className="home-banner__media" style={sourceAspect}>
          {visual}
        </div>
      </div>
    );
  });
  return (
    <section
      className={'home-section home-banners home-banners--' + section.sectionType}
      data-section-type={section.sectionType}
    >
      <SectionHeading section={section} />
      {section.sectionType === 'mega_banner' && banners.length > 1 ? (
        <HeroCarousel label={section.title ?? 'اسلایدر بنرهای دارومارکت'}>{banners}</HeroCarousel>
      ) : (
        <div className={single ? 'home-banners__single' : 'home-banners__list'}>{banners}</div>
      )}
    </section>
  );
}

function ProductCollectionSection({
  section,
  primary,
  analyticsKey,
}: {
  section: HomeSection;
  primary: boolean;
  analyticsKey: string;
}) {
  if (!section.products.length) return null;
  const visual = section.collectionVisual;
  const background = visualBackground(visual);

  return (
    <section
      className="home-section home-products"
      data-section-type={section.sectionType}
      data-analytics-impression="collection_impression"
      data-analytics-click="collection_click"
      data-analytics-key={analyticsKey}
      data-analytics-label={section.title ?? 'product_collection'}
      data-analytics-context="homepage"
      style={background ? { background } : undefined}
    >
      <SectionHeading section={section} />
      <ul
        className="product-grid home-products__grid"
        role="list"
        aria-label={section.title ?? 'محصولات پیشنهادی'}
        tabIndex={section.products.length > 1 ? 0 : undefined}
      >
        {visual?.leadMedia && (
          <li className="home-products__lead">
            <ResponsiveMedia
              media={sourceArtwork(visual.leadMedia)}
              sizes="(min-width: 64rem) 18rem, 35vw"
              primary={primary}
            />
          </li>
        )}
        {section.products.map((product, index) => (
          <li key={product.id}>
            <ProductCard
              product={product}
              requestId="homepage"
              imageSizes={HOME_PRODUCT_IMAGE_SIZES}
              primary={primary && !visual?.leadMedia && index === 0}
            />
          </li>
        ))}
        {section.collectionPath && (
          <li className="home-products__end">
            <a href={section.collectionPath}>
              مشاهده همه <span aria-hidden="true">←</span>
            </a>
          </li>
        )}
      </ul>
    </section>
  );
}

function LandingSection({ section }: { section: HomeSection }) {
  if (!section.landings.length) return null;
  const background = visualBackground(section.landingVisual);
  return (
    <section
      className={'home-section home-landings home-landings--' + (section.displayStyle ?? 'default')}
      data-section-type={section.sectionType}
      style={background ? { background } : undefined}
    >
      <SectionHeading section={section} />
      <ul className="home-landing-grid" role="list">
        {section.landings.map((landing, index) => {
          return (
            <li key={landing.id}>
              <a
                className={
                  'home-landing-card' +
                  (landing.background.backgroundType !== 'none'
                    ? ' home-landing-card--custom-background'
                    : '')
                }
                style={
                  visualBackground(landing.background)
                    ? { background: visualBackground(landing.background) }
                    : undefined
                }
                href={landing.targetPath}
                {...externalLinkAttributes(landing.targetPath, landing.openInNewTab)}
                data-analytics-impression="landing_item_impression"
                data-analytics-click="landing_item_click"
                data-analytics-resource-id={landing.id}
                data-analytics-position={index}
                data-analytics-context="homepage"
              >
                {landing.media && (
                  <ResponsiveMedia media={landing.media} sizes="(min-width: 64rem) 22vw, 50vw" />
                )}
                <span>
                  <b>{landing.title}</b>
                  {landing.subtitle && <small>{landing.subtitle}</small>}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function BrandSection({ section }: { section: HomeSection }) {
  if (!section.brands.length) return null;
  return (
    <section
      className={
        'home-section home__brands home-navigation--' + (section.displayStyle ?? 'default')
      }
      data-section-type={section.sectionType}
    >
      <SectionHeading section={section} />
      <nav aria-label={section.title ?? 'برندها'}>
        <ul
          className="home__brand-grid"
          role="list"
          aria-label={section.title ?? 'فهرست برندها'}
          tabIndex={section.brands.length > 2 ? 0 : undefined}
        >
          {section.brands.map((brand) => (
            <li key={brand.id}>
              <a className="home__brand-link" href={brand.path}>
                <span className="home__brand-monogram" aria-hidden="true">
                  {brand.media ? (
                    <ResponsiveMedia
                      media={brand.media}
                      sizes="10rem"
                      alt=""
                      imageClassName="home__brand-image"
                    />
                  ) : (
                    brand.name.slice(0, 1)
                  )}
                </span>
                <span>{brand.name}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}

function ReadingsSection({ section }: { section: HomeSection }) {
  if (!section.articles.length) return null;
  return (
    <section className="home-section home-readings" data-section-type={section.sectionType}>
      <div className="home-readings__head">
        <SectionHeading section={section} />
        <a className="home-readings__all" href="/blog">
          مشاهده همه ←
        </a>
      </div>
      <div className="home-readings__grid">
        {section.articles.map((article, index) => (
          <ArticleCard key={article.id} article={article} priority={index === 0} />
        ))}
      </div>
    </section>
  );
}

function CategorySection({ section }: { section: HomeSection }) {
  if (!section.categories.length) return null;
  return (
    <section
      className={
        'home-section home__categories home-navigation--' + (section.displayStyle ?? 'default')
      }
      data-section-type={section.sectionType}
    >
      <SectionHeading section={section} />
      <nav aria-label={section.title ?? 'دسته‌بندی‌ها'}>
        <ul
          className="home__category-grid"
          role="list"
          aria-label={section.title ?? 'فهرست دسته‌بندی‌ها'}
          tabIndex={section.categories.length > 2 ? 0 : undefined}
        >
          {section.categories.map((category) => (
            <li key={category.id}>
              <a className="home__category-link" href={category.path}>
                {category.media && (
                  <ResponsiveMedia
                    media={sourceArtwork(category.media)}
                    sizes="6rem"
                    alt=""
                    imageClassName="home__category-image"
                  />
                )}
                <span>{category.name}</span>
                <span className="home__category-arrow" aria-hidden="true">
                  ←
                </span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}

export function Homepage({ home }: { home: HomePageView }) {
  return (
    <div className="home" data-home-section-count={home.sections.length}>
      <h1 className="ui-visually-hidden">دارومارکت؛ فروشگاه آنلاین محصولات سلامت و مراقبت شخصی</h1>
      {home.sections.map((section, index) => {
        const key = section.sectionType + '-' + index;
        if (
          section.sectionType === 'mega_banner' ||
          section.sectionType === 'banner' ||
          section.sectionType === 'banner_list'
        )
          return <BannerSection key={key} section={section} primary={index === 0} />;
        if (section.sectionType === 'product_collection')
          return (
            <ProductCollectionSection
              key={key}
              section={section}
              primary={index === 0}
              analyticsKey={key}
            />
          );
        if (section.sectionType === 'landing_row')
          return <LandingSection key={key} section={section} />;
        if (section.sectionType === 'brand_row')
          return <BrandSection key={key} section={section} />;
        if (section.sectionType === 'category_row')
          return <CategorySection key={key} section={section} />;
        if (section.sectionType === 'readings')
          return <ReadingsSection key={key} section={section} />;
        return null;
      })}

      {!home.sections.length && (
        <section className="home__empty" aria-live="polite">
          <h2>صفحه اصلی هنوز منتشر نشده است</h2>
          <p>پس از انتشار قالب صفحه اصلی از پنل مدیریت، محتوای آن در اینجا نمایش داده می‌شود.</p>
        </section>
      )}
    </div>
  );
}
