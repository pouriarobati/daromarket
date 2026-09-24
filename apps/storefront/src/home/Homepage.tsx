import type { components } from '@daromarket/api-client';
import { ProductCard } from '../product-discovery/ProductCard';

type S = components['schemas'];
type HomePageView = S['HomePageView'];
type HomeSection = S['HomeSectionView'];
type MediaView = S['MediaView'];

function mediaUrl(media: MediaView): string | null {
  const derivative = [...media.derivatives].sort((a, b) => b.width - a.width)[0];
  return derivative?.url ?? null;
}

function SectionHeading({ section }: { section: HomeSection }) {
  return section.title ? <h2 className="home-section__title">{section.title}</h2> : null;
}

function BannerSection({ section }: { section: HomeSection }) {
  if (!section.banners.length) return null;
  const single = section.sectionType === 'mega_banner' || section.sectionType === 'banner';
  return (
    <section className={'home-section home-banners home-banners--' + section.sectionType}>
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
            />
          );
          return banner.targetPath ? (
            <a className="home-banner" href={banner.targetPath} key={banner.id}>
              {visual}
            </a>
          ) : (
            <div className="home-banner" key={banner.id}>{visual}</div>
          );
        })}
      </div>
    </section>
  );
}

function ProductCollectionSection({ section }: { section: HomeSection }) {
  if (!section.products.length) return null;
  return (
    <section className="home-section home-products">
      <SectionHeading section={section} />
      <ul className="product-grid" role="list">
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
    <section className="home-section home-landings">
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
    <section className="home-section home__brands">
      <SectionHeading section={section} />
      <nav aria-label={section.title ?? 'برندها'}>
        <ul className="home__brand-grid ui-grid" role="list">
          {section.brands.map((brand) => (
            <li key={brand.id}>
              <a className="home__brand-link" href={brand.path}>{brand.name}</a>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}

function CategorySection({ section, first }: { section: HomeSection; first: boolean }) {
  if (!section.categories.length) return null;
  return (
    <section className="home-section home__categories">
      <SectionHeading section={section} />
      <nav id={first ? 'categories' : undefined} tabIndex={first ? -1 : undefined} aria-label={section.title ?? 'دسته‌بندی‌ها'}>
        <ul className="home__category-grid ui-grid" role="list">
          {section.categories.map((category) => (
            <li key={category.id}>
              <a className="home__category-link" href={category.path}>{category.name}</a>
            </li>
          ))}
        </ul>
      </nav>
    </section>
  );
}

export function Homepage({ home }: { home: HomePageView }) {
  let categoryRendered = false;
  return (
    <div className="home">
      <header className="home__intro">
        <h1>دارومارکت</h1>
      </header>

      {home.sections.map((section, index) => {
        const key = section.sectionType + '-' + index;
        if (
          section.sectionType === 'mega_banner' ||
          section.sectionType === 'banner' ||
          section.sectionType === 'banner_list'
        ) return <BannerSection key={key} section={section} />;
        if (section.sectionType === 'product_collection')
          return <ProductCollectionSection key={key} section={section} />;
        if (section.sectionType === 'landing_row')
          return <LandingSection key={key} section={section} />;
        if (section.sectionType === 'brand_row')
          return <BrandSection key={key} section={section} />;
        if (section.sectionType === 'category_row') {
          const first = !categoryRendered;
          categoryRendered = true;
          return <CategorySection key={key} section={section} first={first} />;
        }
        return null;
      })}

      {!home.sections.length && (
        <section id="categories" className="home__empty">
          <h2>محتوایی برای نمایش نیست</h2>
          <p>تمپلیت صفحه اصلی هنوز منتشر نشده است.</p>
        </section>
      )}
    </div>
  );
}
