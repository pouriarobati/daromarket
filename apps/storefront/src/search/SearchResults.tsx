import type { components } from '@daromarket/api-client';
import { MobileSheetDetails } from '../product-discovery/MobileSheetDetails.tsx';
import { DiscoverySort, type DiscoveryPriceSort } from '../product-discovery/DiscoverySort.tsx';
import { BrandFacet } from '../product-discovery/BrandFacet.tsx';
import { CategoryFacet } from '../product-discovery/CategoryFacet.tsx';
import { ProgressiveProductGrid } from '../product-discovery/ProgressiveProductGrid.tsx';
import { SearchTelemetry } from './SearchTelemetry.tsx';

type SearchPage = components['schemas']['SearchPage'];

interface SearchState {
  query: string;
  brandId: string;
  categoryId: string;
  sort: DiscoveryPriceSort;
  minPriceToman: string;
  maxPriceToman: string;
  inStockOnly: boolean;
  page: number;
}

function formatFaInteger(value: number): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(value);
}

function formatTomanFromIrr(value: string | null): string {
  if (!value) return '—';
  return (
    new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(BigInt(value) / 10n) +
    ' تومان'
  );
}

function searchStateHref(state: SearchState): string {
  const params = new URLSearchParams();
  if (state.query) params.set('q', state.query);
  if (state.brandId) params.set('brandId', state.brandId);
  if (state.categoryId) params.set('categoryId', state.categoryId);
  if (state.sort) params.set('sort', state.sort);
  if (state.minPriceToman) params.set('minPriceToman', state.minPriceToman);
  if (state.maxPriceToman) params.set('maxPriceToman', state.maxPriceToman);
  if (state.inStockOnly) params.set('availability', 'inStock');
  if (state.page > 1) params.set('page', String(state.page));
  const value = params.toString();
  return value ? '/search?' + value : '/search';
}

export function SearchResults({
  data,
  requestId,
  sort = '',
  brandId = '',
  categoryId = '',
  minPriceToman = '',
  maxPriceToman = '',
  inStockOnly = false,
}: {
  data: SearchPage;
  requestId: string;
  sort?: DiscoveryPriceSort;
  brandId?: string;
  categoryId?: string;
  minPriceToman?: string;
  maxPriceToman?: string;
  inStockOnly?: boolean;
}) {
  const { page, total, pageCount } = data.pageInfo;
  const displayQuery = data.query.trim() || data.normalizedQuery;
  const base: SearchState = {
    query: data.query,
    brandId,
    categoryId,
    sort,
    minPriceToman,
    maxPriceToman,
    inStockOnly,
    page: 1,
  };
  const href = (patch: Partial<SearchState>) => searchStateHref({ ...base, ...patch });
  const activeBrand = data.brandFacet.values.find((item) => item.brandId === brandId);
  const activeCategory = data.categoryFacet.values.find((item) => item.categoryId === categoryId);
  const activeFilterCount =
    Number(Boolean(brandId)) +
    Number(Boolean(categoryId)) +
    Number(Boolean(minPriceToman)) +
    Number(Boolean(maxPriceToman)) +
    Number(inStockOnly);

  const filters = (
    <div className="search-filters">
      <BrandFacet
        facet={data.brandFacet}
        activeBrandId={brandId}
        allHref={href({ brandId: '' })}
        brandHref={(next) => href({ brandId: next })}
      />
      <CategoryFacet
        facet={data.categoryFacet}
        activeCategoryId={categoryId}
        allHref={href({ categoryId: '' })}
        categoryHref={(next) => href({ categoryId: next })}
      />
      <form className="search-price-filter" method="get" action="/search">
        <input type="hidden" name="q" value={data.query} />
        <p className="search-price-filter__range">
          بازه نتایج: {formatTomanFromIrr(data.priceFacet.minIrr)} تا{' '}
          {formatTomanFromIrr(data.priceFacet.maxIrr)}
        </p>
        {brandId && <input type="hidden" name="brandId" value={brandId} />}
        {categoryId && <input type="hidden" name="categoryId" value={categoryId} />}
        {sort && <input type="hidden" name="sort" value={sort} />}
        <label>
          حداقل قیمت (تومان)
          <input
            name="minPriceToman"
            inputMode="numeric"
            pattern="[0-9]*"
            defaultValue={minPriceToman}
          />
        </label>
        <label>
          حداکثر قیمت (تومان)
          <input
            name="maxPriceToman"
            inputMode="numeric"
            pattern="[0-9]*"
            defaultValue={maxPriceToman}
          />
        </label>
        <label className="search-price-filter__stock">
          <input type="checkbox" name="availability" value="inStock" defaultChecked={inStockOnly} />
          <span>فقط کالاهای موجود</span>
          <small>{formatFaInteger(data.availabilityFacet.inStockCount)} محصول</small>
        </label>
        <button type="submit">اعمال فیلتر</button>
      </form>
    </div>
  );

  return (
    <div className="search-page">
      <SearchTelemetry
        normalizedQuery={data.normalizedQuery}
        queryState={data.queryState}
        resultCount={total}
        filters={{
          ...(brandId ? { brandId } : {}),
          ...(categoryId ? { categoryId } : {}),
          ...(sort ? { sort } : {}),
          ...(minPriceToman ? { minPriceToman } : {}),
          ...(maxPriceToman ? { maxPriceToman } : {}),
          ...(inStockOnly ? { availability: 'inStock' } : {}),
        }}
      />
      <header className="search-page__header">
        <div>
          <span className="search-page__eyebrow">جستجوی هوشمند دارومارکت</span>
          <h1>{displayQuery ? 'نتایج «' + displayQuery + '»' : 'جستجوی محصولات'}</h1>
          {data.queryState === 'results' && (
            <p>{formatFaInteger(total)} محصول مطابق جستجو و فیلترهای شما</p>
          )}
        </div>
        {data.queryState === 'results' && (
          <span className="search-page__result-count">{formatFaInteger(total)} نتیجه</span>
        )}
      </header>
      {activeFilterCount > 0 && (
        <nav className="search-active-filters" aria-label="فیلترهای فعال">
          <span>فیلترهای فعال:</span>
          {activeBrand && <a href={href({ brandId: '' })}>برند: {activeBrand.name} ×</a>}
          {activeCategory && <a href={href({ categoryId: '' })}>کتگوری: {activeCategory.name} ×</a>}
          {minPriceToman && <a href={href({ minPriceToman: '' })}>حداقل قیمت ×</a>}
          {maxPriceToman && <a href={href({ maxPriceToman: '' })}>حداکثر قیمت ×</a>}
          {inStockOnly && <a href={href({ inStockOnly: false })}>فقط موجود ×</a>}
          <a
            className="search-active-filters__clear"
            href={href({
              brandId: '',
              categoryId: '',
              minPriceToman: '',
              maxPriceToman: '',
              inStockOnly: false,
            })}
          >
            پاک کردن همه
          </a>
        </nav>
      )}

      {data.queryState === 'empty' && (
        <section className="search-page__state" aria-labelledby="search-empty-heading">
          <h2 id="search-empty-heading">دنبال چه محصولی هستید؟</h2>
          <p>نام محصول، برند، کتگوری یا کد SKU را در کادر جستجو وارد کنید.</p>
          <a href="/">بازگشت به صفحه اصلی</a>
        </section>
      )}

      {data.queryState === 'no_results' && (
        <section className="search-page__state" aria-labelledby="search-no-results-heading">
          <h2 id="search-no-results-heading">محصولی پیدا نشد</h2>
          <p>برای «{displayQuery}» با فیلترهای فعلی نتیجه‌ای پیدا نشد.</p>
          <a
            href={href({
              brandId: '',
              categoryId: '',
              minPriceToman: '',
              maxPriceToman: '',
              inStockOnly: false,
              sort: '',
            })}
          >
            حذف همه فیلترها
          </a>
        </section>
      )}

      {data.queryState === 'no_results' && (
        <MobileSheetDetails
          className="search-filter-panel search-filter-panel--standalone"
          title="فیلترهای جستجو"
        >
          <summary>ویرایش فیلترها ({formatFaInteger(activeFilterCount)})</summary>
          {filters}
        </MobileSheetDetails>
      )}
      {data.queryState === 'results' && (
        <div className="search-page__workspace">
          <aside className="search-page__sidebar" aria-label="فیلترهای جستجو">
            <MobileSheetDetails className="search-filter-panel" title="فیلترهای جستجو">
              <summary>
                <span>فیلترها</span>
                <small>{formatFaInteger(activeFilterCount)} فعال</small>
              </summary>
              {filters}
            </MobileSheetDetails>
          </aside>

          <section className="search-page__results" aria-label="نتایج محصولات">
            <DiscoverySort
              active={sort}
              defaultHref={href({ sort: '' })}
              ascendingHref={href({ sort: 'priceAsc' })}
              descendingHref={href({ sort: 'priceDesc' })}
              newestHref={href({ sort: 'newest' })}
              bestSellingHref={href({ sort: 'bestSelling' })}
            />
            <ProgressiveProductGrid
              initialItems={data.items}
              initialRequestId={requestId}
              initialPage={page}
              pageCount={pageCount}
              total={total}
              pageSize={data.pageInfo.pageSize}
              pageHref={href({ page })}
              source={{
                kind: 'search',
                query: data.query,
                sort,
                brandId,
                categoryId,
                minPriceToman,
                maxPriceToman,
                inStockOnly,
              }}
              analyticsContext="search"
              secondaryClickEvent="search_result_click"
            />
          </section>
        </div>
      )}
    </div>
  );
}
