import type { components } from '@daromarket/api-client';
import { DiscoverySort, type DiscoveryPriceSort } from './product-discovery/DiscoverySort.tsx';
import { BrandFacet } from './product-discovery/BrandFacet.tsx';
import { ProgressiveProductGrid } from './product-discovery/ProgressiveProductGrid.tsx';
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
  const activeBrand = data.brandFacet.values.find((value) => value.brandId === brandId);
  const clearBrandHref = listingStateHref(data.seo.path, '', sort, 1);

  return (
    <div className="plp">
      <Breadcrumb items={data.breadcrumb} />
      <header className="plp__header">
        <div className="plp__heading">
          <span className="plp__eyebrow">کتگوری</span>
          <h1>{data.category.name}</h1>
          <p className="plp__count">{formatFaInteger(total)} محصول</p>
        </div>
        <span className="plp__result-badge" aria-hidden="true">
          {formatFaInteger(total)} نتیجه
        </span>
      </header>

      {activeBrand && (
        <nav className="plp__active-filters" aria-label="فیلترهای فعال">
          <span>فیلتر فعال</span>
          <a href={clearBrandHref}>برند: {activeBrand.name} ×</a>
        </nav>
      )}

      <div className="plp__workspace">
        <aside className="plp__filters" aria-label="فیلترهای محصولات">
          <div className="plp__filters-heading">
            <strong>فیلترها</strong>
            {activeBrand && <small>۱ فعال</small>}
          </div>
          <BrandFacet
            facet={data.brandFacet}
            activeBrandId={brandId}
            allHref={clearBrandHref}
            brandHref={(nextBrandId) => listingStateHref(data.seo.path, nextBrandId, sort, 1)}
          />
        </aside>

        <section className="plp__results" aria-label={`محصولات ${data.category.name}`}>
          {total > 0 && (
            <div className="plp__toolbar">
              <DiscoverySort
                active={sort}
                defaultHref={listingStateHref(data.seo.path, brandId, '', 1)}
                ascendingHref={listingStateHref(data.seo.path, brandId, 'priceAsc', 1)}
                descendingHref={listingStateHref(data.seo.path, brandId, 'priceDesc', 1)}
                newestHref={listingStateHref(data.seo.path, brandId, 'newest', 1)}
                bestSellingHref={listingStateHref(data.seo.path, brandId, 'bestSelling', 1)}
              />
            </div>
          )}

          {data.items.length ? (
            <ProgressiveProductGrid
              initialItems={data.items}
              initialRequestId={requestId}
              initialPage={page}
              pageCount={pageCount}
              total={total}
              pageSize={data.pageInfo.pageSize}
              pageHref={listingStateHref(data.seo.path, brandId, sort, page)}
              source={{
                kind: 'category',
                resourceId: data.category.id,
                sort,
                brandId,
              }}
            />
          ) : (
            <section className="plp__empty" aria-labelledby="plp-empty-heading">
              <h2 id="plp-empty-heading">محصولی برای نمایش نیست</h2>
              <p>
                {brandId
                  ? 'محصولی با این برند در دسته‌بندی پیدا نشد. فیلتر برند را تغییر دهید یا حذف کنید.'
                  : 'هنوز محصول فعالی در این کتگوری وجود ندارد.'}
              </p>
              {brandId && (
                <a className="plp__recovery" href={clearBrandHref}>
                  حذف فیلتر برند
                </a>
              )}
            </section>
          )}
        </section>
      </div>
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
    <div className="plp plp--brand">
      <header className="plp__header">
        <div className="plp__heading">
          <span className="plp__eyebrow">برند</span>
          <h1>{data.brand.name}</h1>
          <p className="plp__count">{formatFaInteger(total)} محصول</p>
        </div>
        <span className="plp__result-badge" aria-hidden="true">
          {formatFaInteger(total)} نتیجه
        </span>
      </header>

      <section
        className="plp__results plp__results--wide"
        aria-label={`محصولات ${data.brand.name}`}
      >
        {total > 0 && (
          <div className="plp__toolbar">
            <DiscoverySort
              active={sort}
              defaultHref={listingStateHref(data.seo.path, '', '', 1)}
              ascendingHref={listingStateHref(data.seo.path, '', 'priceAsc', 1)}
              descendingHref={listingStateHref(data.seo.path, '', 'priceDesc', 1)}
              newestHref={listingStateHref(data.seo.path, '', 'newest', 1)}
              bestSellingHref={listingStateHref(data.seo.path, '', 'bestSelling', 1)}
            />
          </div>
        )}
        {data.items.length ? (
          <ProgressiveProductGrid
            initialItems={data.items}
            initialRequestId={requestId}
            initialPage={page}
            pageCount={pageCount}
            total={total}
            pageSize={data.pageInfo.pageSize}
            pageHref={listingStateHref(data.seo.path, '', sort, page)}
            source={{
              kind: 'brand',
              resourceId: data.brand.id,
              sort,
            }}
          />
        ) : (
          <section className="plp__empty" aria-labelledby="brand-empty-heading">
            <h2 id="brand-empty-heading">محصولی برای نمایش نیست</h2>
            <p>هنوز محصول فعالی برای این برند وجود ندارد.</p>
          </section>
        )}
      </section>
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
