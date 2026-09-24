import type { components } from '@daromarket/api-client';
import { DiscoverySort, type DiscoveryPriceSort } from './product-discovery/DiscoverySort.tsx';
import { BrandFacet } from './product-discovery/BrandFacet.tsx';
import { ProductCard } from './product-discovery/ProductCard.tsx';
import { ProductDetail } from './pdp/PdpPresentation.tsx';
type S = components['schemas'];
function Breadcrumb({ items }: { items: S['ProductPage']['breadcrumb'] }) {
  return (
    <nav className="storefront-breadcrumb" aria-label="مسیر صفحه">
      <a href="/">دارومارکت</a>
      {items.map((c) => (
        <span key={c.path}>
          {' '}
          / <a href={c.path}>{c.label}</a>
        </span>
      ))}
    </nav>
  );
}
export function ProductContent({ data }: { data: S['ProductPage'] }) {
  return (
    <>
      <Breadcrumb items={data.breadcrumb} />
      <ProductDetail data={data} />
    </>
  );
}
export function CategoryContent({
  data,
  requestId,
  sort = '',
  brandId = '',
}: {
  data: S['CategoryPage'];
  requestId: string;
  sort?: DiscoveryPriceSort;
  brandId?: string;
}) {
  const { page, pageCount, total } = data.pageInfo;
  return (
    <div className="plp">
      <Breadcrumb items={data.breadcrumb} />
      <header className="plp__header">
        <h1>{data.category.name}</h1>
        <p className="plp__count">{formatFaInteger(total)} محصول</p>
      </header>
      <BrandFacet
        facet={data.brandFacet}
        activeBrandId={brandId}
        allHref={listingStateHref(data.seo.path, '', sort, 1)}
        brandHref={(nextBrandId) => listingStateHref(data.seo.path, nextBrandId, sort, 1)}
      />
      {total > 0 && (
        <DiscoverySort
          active={sort}
          defaultHref={listingStateHref(data.seo.path, brandId, '', 1)}
          ascendingHref={listingStateHref(data.seo.path, brandId, 'priceAsc', 1)}
          descendingHref={listingStateHref(data.seo.path, brandId, 'priceDesc', 1)}
        />
      )}
      {data.items.length ? (
        <ul className="product-grid">
          {data.items.map((product, index) => (
            <li key={productListKey(product, index)}>
              <ProductCard product={product} requestId={requestId} primary={index === 0} />
            </li>
          ))}
        </ul>
      ) : (
        <section className="plp__empty" aria-labelledby="plp-empty-heading">
          <h2 id="plp-empty-heading">محصولی برای نمایش نیست</h2>
          <p>
            {brandId
              ? 'محصولی با این برند در دسته‌بندی پیدا نشد. فیلتر برند را تغییر دهید یا حذف کنید.'
              : 'هنوز محصول منتشرشده‌ای در این دسته‌بندی وجود ندارد.'}
          </p>
        </section>
      )}
      {pageCount > 1 && (
        <nav className="plp__pagination" aria-label="صفحه‌بندی">
          {page > 1 && (
            <a rel="prev" href={listingStateHref(data.seo.path, brandId, sort, page - 1)}>
              صفحه قبل
            </a>
          )}
          <span className="plp__page" aria-current="page">
            صفحه {formatFaInteger(page)} از {formatFaInteger(pageCount)}
          </span>
          {page < pageCount && (
            <a rel="next" href={listingStateHref(data.seo.path, brandId, sort, page + 1)}>
              صفحه بعد
            </a>
          )}
        </nav>
      )}
    </div>
  );
}

export function BrandContent({
  data,
  requestId,
  sort = '',
}: {
  data: S['BrandPage'];
  requestId: string;
  sort?: DiscoveryPriceSort;
}) {
  const { page, pageCount, total } = data.pageInfo;
  return (
    <div className="plp">
      <header className="plp__header">
        <h1>{data.brand.name}</h1>
        <p className="plp__count">{formatFaInteger(total)} محصول</p>
      </header>
      {total > 0 && (
        <DiscoverySort
          active={sort}
          defaultHref={listingStateHref(data.seo.path, '', '', 1)}
          ascendingHref={listingStateHref(data.seo.path, '', 'priceAsc', 1)}
          descendingHref={listingStateHref(data.seo.path, '', 'priceDesc', 1)}
        />
      )}
      {data.items.length ? (
        <ul className="product-grid">
          {data.items.map((product, index) => (
            <li key={productListKey(product, index)}>
              <ProductCard product={product} requestId={requestId} primary={index === 0} />
            </li>
          ))}
        </ul>
      ) : (
        <section className="plp__empty" aria-labelledby="brand-empty-heading">
          <h2 id="brand-empty-heading">محصولی برای نمایش نیست</h2>
          <p>هنوز محصول منتشرشده‌ای برای این برند وجود ندارد.</p>
        </section>
      )}
      {pageCount > 1 && (
        <nav className="plp__pagination" aria-label="صفحه‌بندی">
          {page > 1 && (
            <a rel="prev" href={listingStateHref(data.seo.path, '', sort, page - 1)}>
              صفحه قبل
            </a>
          )}
          <span className="plp__page" aria-current="page">
            صفحه {formatFaInteger(page)} از {formatFaInteger(pageCount)}
          </span>
          {page < pageCount && (
            <a rel="next" href={listingStateHref(data.seo.path, '', sort, page + 1)}>
              صفحه بعد
            </a>
          )}
        </nav>
      )}
    </div>
  );
}

function listingStateHref(
  path: string,
  brandId: string,
  sort: DiscoveryPriceSort,
  page: number,
): string {
  const params = new URLSearchParams();
  if (brandId) params.set('brandId', brandId);
  if (sort) params.set('sort', sort);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

function formatFaInteger(value: number): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(value);
}

function productListKey(product: S['ProductCard'], index: number): string {
  const value = product as unknown;
  if (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    value.id.trim().length > 0
  ) {
    return value.id;
  }
  return `invalid-product-${index}`;
}
