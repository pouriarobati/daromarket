import type { components } from '@daromarket/api-client';
import { ProductCard } from '../product-discovery/ProductCard.tsx';

type S = components['schemas'];
type HomePageView = S['HomePageView'];
type HomeSection = S['HomeSectionView'];
type MediaView = S['MediaView'];

function mediaUrl(media: MediaView): string | null {
  const derivative = [...media.derivatives].sort((a, b) => b.width - a.width)[0];
  return derivative?.url ?? null;
}

function SectionHeading({ section }: { section: HomeSection }) {
  return section.title ? (
    <header className="home-section__heading">
      <h2>{section.title}</h2>
    </header>
  ) : null;
}

function BannerSection({ section }: { section: HomeSection }) {
  if (!section.banners.length) return null;
  const single = section.sectionType === 'mega_banner' || section.sectionType === 'banner';
  return (
    <section
      className={'home-section home-banners home-banners--' + section.sectionType}
      data-section-type={section.sectionType}
    >
      <SectionHeading section={section} />
      <div className={single ? 'home-banners__single' : 'home-banners__list'}>
        {section.banners.map((banner) => {
          const src = mediaUrl(banner.media);
          if (!src) return null;
          const visual = (
            <img
              src={src}
              alt={banner.media.alt}
              width={banner.media.derivatives[0]?.width}
              height={banner.media.derivatives[0]?.height}
              loading={section.sectionType === 'mega_banner' ? 'eager' : 'lazy'}
              fetchPriority={section.sectionType === 'mega_banner' ? 'high' : 'auto'}
            />
          );
          const ratioClass = 'home-banner home-banner--ratio-' + banner.ratio.replace(':', '-');
          return banner.targetPath ? (
            <a className={ratioClass} href={banner.targetPath} key={banner.id}>
              {visual}
            </a>
          ) : (
            <div className={ratioClass} key={banner.id}>
              {visual}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ProductCollectionSection({ section }: { section: HomeSection }) {
  if (!section.products.length) return null;
  const visual = section.collectionVisual;
  const background =
    visual?.backgroundType === 'solid'
      ? (visual.backgroundColor ?? undefined)
      : visual?.backgroundType === 'linear_gradient' && visual.gradientFrom && visual.gradientTo
        ? `linear-gradient(${visual.gradientAngle}deg, ${visual.gradientFrom}, ${visual.gradientTo})`
        : visual?.backgroundType === 'radial_gradient' && visual.gradientFrom && visual.gradientTo
          ? `radial-gradient(circle, ${visual.gradientFrom}, ${visual.gradientTo})`
          : undefined;
  const leadSrc = visual?.leadMedia ? mediaUrl(visual.leadMedia) : null;
  return (
    <section
      className="home-section home-products"
      data-section-type={section.sectionType}
      style={background ? { background } : undefined}
    >
      <SectionHeading section={section} />
      <ul className="product-grid home-products__grid" role="list">
        {leadSrc && (
          <li className="home-products__lead">
            <img src={leadSrc} alt={visual?.leadMedia?.alt ?? section.title ?? ''} loading="lazy" />
          </li>
        )}
        {section.products.map((product, index) => (
          <li key={product.id}>
            <ProductCard product={product} requestId="homepage" primary={index === 0} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function LandingSection({ section }: { section: HomeSection }) {
  if (!section.landings.length) return null;
  return (
    <section className="home-section home-landings" data-section-type={section.sectionType}>
      <SectionHeading section={section} />
      <ul className="home-landing-grid" role="list">
        {section.landings.map((landing) => {
          const src = landing.media ? mediaUrl(landing.media) : null;
          return (
            <li key={landing.id}>
              <a className="home-landing-card" href={landing.targetPath}>
                {src && (
                  <img
                    src={src}
                    alt={landing.media?.alt ?? landing.title}
                    width={landing.media?.derivatives[0]?.width}
                    height={landing.media?.derivatives[0]?.height}
                    loading="lazy"
                  />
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
    <section className="home-section home__brands" data-section-type={section.sectionType}>
      <SectionHeading section={section} />
      <nav aria-label={section.title ?? 'برندها'}>
        <ul className="home__brand-grid" role="list">
          {section.brands.map((brand) => (
            <li key={brand.id}>
              <a className="home__brand-link" href={brand.path}>
                <span className="home__brand-monogram" aria-hidden="true">
                  {brand.name.slice(0, 1)}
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

function CategorySection({ section }: { section: HomeSection }) {
  if (!section.categories.length) return null;
  return (
    <section className="home-section home__categories" data-section-type={section.sectionType}>
      <SectionHeading section={section} />
      <nav aria-label={section.title ?? 'دسته‌بندی‌ها'}>
        <ul className="home__category-grid" role="list">
          {section.categories.map((category) => (
            <li key={category.id}>
              <a className="home__category-link" href={category.path}>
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
      {home.sections.map((section, index) => {
        const key = section.sectionType + '-' + index;
        if (
          section.sectionType === 'mega_banner' ||
          section.sectionType === 'banner' ||
          section.sectionType === 'banner_list'
        )
          return <BannerSection key={key} section={section} />;
        if (section.sectionType === 'product_collection')
          return <ProductCollectionSection key={key} section={section} />;
        if (section.sectionType === 'landing_row')
          return <LandingSection key={key} section={section} />;
        if (section.sectionType === 'brand_row')
          return <BrandSection key={key} section={section} />;
        if (section.sectionType === 'category_row')
          return <CategorySection key={key} section={section} />;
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
