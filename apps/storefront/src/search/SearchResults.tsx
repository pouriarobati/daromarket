import type { components } from '@daromarket/api-client';
import { DiscoverySort, type DiscoveryPriceSort } from '../product-discovery/DiscoverySort.tsx';
import { BrandFacet } from '../product-discovery/BrandFacet.tsx';
import { ProductCard } from '../product-discovery/ProductCard.tsx';

type SearchPage = components['schemas']['SearchPage'];

function formatFaInteger(value: number): string {
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(value);
}

function searchStateHref(
  query: string,
  brandId: string,
  sort: DiscoveryPriceSort,
  page: number,
): string {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (brandId) params.set('brandId', brandId);
  if (sort) params.set('sort', sort);
  if (page > 1) params.set('page', String(page));
  const value = params.toString();
  return value ? '/search?' + value : '/search';
}

export function SearchResults({
  data,
  requestId,
  sort = '',
  brandId = '',
}: {
  data: SearchPage;
  requestId: string;
  sort?: DiscoveryPriceSort;
  brandId?: string;
}) {
  const { page, total, pageCount } = data.pageInfo;
  const displayQuery = data.query.trim() || data.normalizedQuery;
  return (
    <div className="search-page">
      <header className="search-page__header">
        <h1>جستجوی محصولات</h1>
        {data.queryState === 'results' && (
          <p>
            {formatFaInteger(total)} محصول برای «{displayQuery}»
          </p>
        )}
      </header>

      {data.queryState === 'empty' && (
        <section className="search-page__state" aria-labelledby="search-empty-heading">
          <h2 id="search-empty-heading">عبارت جستجو را وارد کنید</h2>
          <p>نام محصول، برند، دسته‌بندی یا کد SKU را در کادر جستجو وارد کنید.</p>
          <a href="/#categories">مشاهده دسته‌بندی‌ها</a>
        </section>
      )}

      {data.queryState === 'no_results' && (
        <section className="search-page__state" aria-labelledby="search-no-results-heading">
          <h2 id="search-no-results-heading">محصولی پیدا نشد</h2>
          <p>
            برای «{displayQuery}»{brandId ? ' با فیلتر برند فعلی' : ''} نتیجه‌ای در محصولات منتشرشده
            پیدا نشد.
          </p>
          <a href="/#categories">مشاهده دسته‌بندی‌ها</a>
        </section>
      )}
      {data.queryState !== 'empty' && (
        <BrandFacet
          facet={data.brandFacet}
          activeBrandId={brandId}
          allHref={searchStateHref(data.query, '', sort, 1)}
          brandHref={(nextBrandId) => searchStateHref(data.query, nextBrandId, sort, 1)}
        />
      )}
      {data.queryState === 'results' && (
        <>
          <DiscoverySort
            active={sort}
            defaultHref={searchStateHref(data.query, brandId, '', 1)}
            ascendingHref={searchStateHref(data.query, brandId, 'priceAsc', 1)}
            descendingHref={searchStateHref(data.query, brandId, 'priceDesc', 1)}
          />
          <ul className="product-grid" role="list">
            {data.items.map((product, index) => (
              <li key={product.id}>
                <ProductCard product={product} requestId={requestId} primary={index === 0} />
              </li>
            ))}
          </ul>

          {pageCount > 1 && (
            <nav className="search-page__pagination" aria-label="صفحه‌بندی نتایج جستجو">
              {page > 1 && (
                <a rel="prev" href={searchStateHref(data.query, brandId, sort, page - 1)}>
                  صفحه قبل
                </a>
              )}
              <span aria-current="page">
                صفحه {formatFaInteger(page)} از {formatFaInteger(pageCount)}
              </span>
              {page < pageCount && (
                <a rel="next" href={searchStateHref(data.query, brandId, sort, page + 1)}>
                  صفحه بعد
                </a>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
