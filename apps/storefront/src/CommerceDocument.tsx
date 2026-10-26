import type { components } from '@daromarket/api-client';
import type { ReactNode } from 'react';
import {
  DiscoverySort,
  DiscoverySortChoices,
  type DiscoveryPriceSort,
} from './product-discovery/DiscoverySort.tsx';
import { BrandFacet } from './product-discovery/BrandFacet.tsx';
import { CommerceFacetFilter } from './product-discovery/CommerceFacetFilter.tsx';
import { MobileSheetDetails } from './product-discovery/MobileSheetDetails.tsx';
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

interface ListingState {
  brandId: string;
  sort: DiscoveryPriceSort;
  minPriceToman: string;
  maxPriceToman: string;
  inStockOnly: boolean;
  page: number;
}

function listingStateHref(path: string, state: ListingState): string {
  const params = new URLSearchParams();
  if (state.brandId) params.set('brandId', state.brandId);
  if (state.minPriceToman) params.set('minPriceToman', state.minPriceToman);
  if (state.maxPriceToman) params.set('maxPriceToman', state.maxPriceToman);
  if (state.inStockOnly) params.set('availability', 'inStock');
  if (state.sort) params.set('sort', state.sort);
  if (state.page > 1) params.set('page', String(state.page));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

function commerceHidden(state: ListingState, includeBrand: boolean): Record<string, string> {
  return {
    ...(includeBrand && state.brandId ? { brandId: state.brandId } : {}),
    ...(state.sort ? { sort: state.sort } : {}),
  };
}

// Native closed <details> hides its contents even when CSS forces the body to display.
// Render a persistent desktop rail and an independent mobile disclosure so both
// layouts have correct visibility, focus, and accessibility semantics before hydration.
export function PlpFilterPanel({
  activeFilterCount,
  children,
}: {
  activeFilterCount: number;
  children: ReactNode;
}) {
  return (
    <>
      <section className="plp-filter-panel plp-filter-panel--desktop" aria-label="فیلترهای محصولات">
        <h2 className="plp-filter-panel__desktop-heading">فیلترها</h2>
        <div className="plp-filter-panel__body">{children}</div>
      </section>
      <MobileSheetDetails
        className="plp-filter-panel plp-filter-panel--mobile"
        title="فیلتر و مرتب‌سازی"
      >
        <summary>
          <span>فیلتر و مرتب‌سازی</span>
          {activeFilterCount > 0 && (
            <small aria-label={`${formatFaInteger(activeFilterCount)} فیلتر فعال`}>
              {formatFaInteger(activeFilterCount)}
            </small>
          )}
        </summary>
        <div className="plp-filter-panel__body">{children}</div>
      </MobileSheetDetails>
    </>
  );
}

export function CategoryContent({
  data,
  requestId,
  sort = '',
  brandId = '',
  minPriceToman = '',
  maxPriceToman = '',
  inStockOnly = false,
}: {
  data: S['CategoryPage'];
  requestId: string;
  sort?: DiscoveryPriceSort;
  brandId?: string;
  minPriceToman?: string;
  maxPriceToman?: string;
  inStockOnly?: boolean;
}) {
  const { page, pageCount, total } = data.pageInfo;
  const base: ListingState = {
    brandId,
    sort,
    minPriceToman,
    maxPriceToman,
    inStockOnly,
    page: 1,
  };
  const href = (patch: Partial<ListingState>) =>
    listingStateHref(data.seo.path, { ...base, ...patch });
  const activeBrand = data.brandFacet.values.find((value) => value.brandId === brandId);
  const activeFilterCount =
    Number(Boolean(brandId)) +
    Number(Boolean(minPriceToman)) +
    Number(Boolean(maxPriceToman)) +
    Number(inStockOnly);
  const clearAllHref = href({
    brandId: '',
    minPriceToman: '',
    maxPriceToman: '',
    inStockOnly: false,
  });

  return (
    <div className="plp">
      <Breadcrumb items={data.breadcrumb} />
      <header className="plp__header">
        <div className="plp__heading">
          <span className="plp__eyebrow">کتگوری</span>
          <h1>{data.category.name}</h1>
          <p className="plp__count">{formatFaInteger(total)} محصول</p>
        </div>
      </header>

      {activeFilterCount > 0 && (
        <nav className="plp__active-filters" aria-label="فیلترهای فعال">
          <span>فیلترهای فعال</span>
          {activeBrand && <a href={href({ brandId: '' })}>برند: {activeBrand.name} ×</a>}
          {minPriceToman && <a href={href({ minPriceToman: '' })}>حداقل قیمت ×</a>}
          {maxPriceToman && <a href={href({ maxPriceToman: '' })}>حداکثر قیمت ×</a>}
          {inStockOnly && <a href={href({ inStockOnly: false })}>فقط موجود ×</a>}
          <a className="plp__clear-filters" href={clearAllHref}>
            پاک کردن همه
          </a>
        </nav>
      )}

      <div className="plp__workspace">
        <aside className="plp__filters" aria-label="فیلترهای محصولات">
          <PlpFilterPanel activeFilterCount={activeFilterCount}>
            {total > 0 && (
              <DiscoverySortChoices
                active={sort}
                defaultHref={href({ sort: '' })}
                ascendingHref={href({ sort: 'priceAsc' })}
                descendingHref={href({ sort: 'priceDesc' })}
                newestHref={href({ sort: 'newest' })}
                bestSellingHref={href({ sort: 'bestSelling' })}
              />
            )}
            <BrandFacet
              facet={data.brandFacet}
              activeBrandId={brandId}
              allHref={href({ brandId: '' })}
              brandHref={(nextBrandId) => href({ brandId: nextBrandId })}
            />
            <CommerceFacetFilter
              action={data.seo.path}
              hidden={commerceHidden(base, true)}
              minPriceToman={minPriceToman}
              maxPriceToman={maxPriceToman}
              inStockOnly={inStockOnly}
              priceFacet={data.priceFacet}
              availabilityFacet={data.availabilityFacet}
            />
          </PlpFilterPanel>
        </aside>

        <section className="plp__results" aria-label={`محصولات ${data.category.name}`}>
          {total > 0 && (
            <div className="plp__toolbar">
              <DiscoverySort
                active={sort}
                defaultHref={href({ sort: '' })}
                ascendingHref={href({ sort: 'priceAsc' })}
                descendingHref={href({ sort: 'priceDesc' })}
                newestHref={href({ sort: 'newest' })}
                bestSellingHref={href({ sort: 'bestSelling' })}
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
              pageHref={href({ page })}
              source={{
                kind: 'category',
                resourceId: data.category.id,
                sort,
                brandId,
                minPriceToman,
                maxPriceToman,
                inStockOnly,
              }}
            />
          ) : (
            <section className="plp__empty" aria-labelledby="plp-empty-heading">
              <h2 id="plp-empty-heading">محصولی برای نمایش نیست</h2>
              <p>
                {activeFilterCount
                  ? 'محصولی با فیلترهای فعلی در این کتگوری پیدا نشد. فیلترها را تغییر دهید یا حذف کنید.'
                  : 'هنوز محصول فعالی در این کتگوری وجود ندارد.'}
              </p>
              {activeFilterCount > 0 && (
                <a className="plp__recovery" href={clearAllHref}>
                  حذف همه فیلترها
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
  minPriceToman = '',
  maxPriceToman = '',
  inStockOnly = false,
}: {
  data: S['BrandPage'];
  requestId: string;
  sort?: DiscoveryPriceSort;
  minPriceToman?: string;
  maxPriceToman?: string;
  inStockOnly?: boolean;
}) {
  const { page, pageCount, total } = data.pageInfo;
  const base: ListingState = {
    brandId: '',
    sort,
    minPriceToman,
    maxPriceToman,
    inStockOnly,
    page: 1,
  };
  const href = (patch: Partial<ListingState>) =>
    listingStateHref(data.seo.path, { ...base, ...patch });
  const activeFilterCount =
    Number(Boolean(minPriceToman)) + Number(Boolean(maxPriceToman)) + Number(inStockOnly);
  const clearAllHref = href({ minPriceToman: '', maxPriceToman: '', inStockOnly: false });

  return (
    <div className="plp plp--brand">
      <header className="plp__header">
        <div className="plp__heading">
          <span className="plp__eyebrow">برند</span>
          <h1>{data.brand.name}</h1>
          <p className="plp__count">{formatFaInteger(total)} محصول</p>
        </div>
      </header>

      {activeFilterCount > 0 && (
        <nav className="plp__active-filters" aria-label="فیلترهای فعال">
          <span>فیلترهای فعال</span>
          {minPriceToman && <a href={href({ minPriceToman: '' })}>حداقل قیمت ×</a>}
          {maxPriceToman && <a href={href({ maxPriceToman: '' })}>حداکثر قیمت ×</a>}
          {inStockOnly && <a href={href({ inStockOnly: false })}>فقط موجود ×</a>}
          <a className="plp__clear-filters" href={clearAllHref}>
            پاک کردن همه
          </a>
        </nav>
      )}

      <div className="plp__workspace">
        <aside className="plp__filters" aria-label="فیلترهای محصولات">
          <PlpFilterPanel activeFilterCount={activeFilterCount}>
            {total > 0 && (
              <DiscoverySortChoices
                active={sort}
                defaultHref={href({ sort: '' })}
                ascendingHref={href({ sort: 'priceAsc' })}
                descendingHref={href({ sort: 'priceDesc' })}
                newestHref={href({ sort: 'newest' })}
                bestSellingHref={href({ sort: 'bestSelling' })}
              />
            )}
            <CommerceFacetFilter
              action={data.seo.path}
              hidden={commerceHidden(base, false)}
              minPriceToman={minPriceToman}
              maxPriceToman={maxPriceToman}
              inStockOnly={inStockOnly}
              priceFacet={data.priceFacet}
              availabilityFacet={data.availabilityFacet}
            />
          </PlpFilterPanel>
        </aside>

        <section className="plp__results" aria-label={`محصولات ${data.brand.name}`}>
          {total > 0 && (
            <div className="plp__toolbar">
              <DiscoverySort
                active={sort}
                defaultHref={href({ sort: '' })}
                ascendingHref={href({ sort: 'priceAsc' })}
                descendingHref={href({ sort: 'priceDesc' })}
                newestHref={href({ sort: 'newest' })}
                bestSellingHref={href({ sort: 'bestSelling' })}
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
              pageHref={href({ page })}
              source={{
                kind: 'brand',
                resourceId: data.brand.id,
                sort,
                minPriceToman,
                maxPriceToman,
                inStockOnly,
              }}
            />
          ) : (
            <section className="plp__empty" aria-labelledby="brand-empty-heading">
              <h2 id="brand-empty-heading">محصولی برای نمایش نیست</h2>
              <p>
                {activeFilterCount
                  ? 'محصولی با فیلترهای فعلی برای این برند پیدا نشد.'
                  : 'هنوز محصول فعالی برای این برند وجود ندارد.'}
              </p>
              {activeFilterCount > 0 && (
                <a className="plp__recovery" href={clearAllHref}>
                  حذف همه فیلترها
                </a>
              )}
            </section>
          )}
        </section>
      </div>
    </div>
  );
}

function formatFaInteger(value: number): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(value);
}
