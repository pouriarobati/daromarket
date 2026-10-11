import { serverCommerceClient } from '../../src/commerce/server';
import { cache } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import { CommerceError } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../../src/config/server';
import { ProductContent, CategoryContent, BrandContent } from '../../src/CommerceDocument';
import { StorefrontDocumentClient } from '../../src/commerce/StorefrontDocumentClient';
import type { DiscoveryPriceSort } from '../../src/product-discovery/DiscoverySort';
import { StorefrontShell } from '../../src/shell/StorefrontShell';
export const dynamic = 'force-dynamic';
interface Props {
  params: Promise<{ segments: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}
function publicPath(segments: string[]): string {
  try {
    return (
      '/' +
      segments.map((segment) => encodeURIComponent(decodeURIComponent(segment))).join('/') +
      '/'
    );
  } catch {
    notFound();
  }
}
async function tryLegacyBlogRedirect(
  client: Awaited<ReturnType<typeof serverCommerceClient>>,
  path: string,
) {
  const parts = path.split('/').filter(Boolean);
  if (parts.length !== 1) return;
  let slug: string;
  try {
    slug = decodeURIComponent(parts[0]!);
  } catch {
    return;
  }
  try {
    const detail = await client.call('storefront.content.article.get', { params: { slug } });
    permanentRedirect(detail.redirectPath ?? detail.article.path);
  } catch (error) {
    if (error instanceof CommerceError && error.status === 404) return;
    throw error;
  }
}

const load = cache(
  async (
    path: string,
    page: string,
    selected: string,
    sort: DiscoveryPriceSort,
    brandId: string,
    minPriceToman: string,
    maxPriceToman: string,
    inStockOnly: boolean,
    hasPage: boolean,
    hasSelected: boolean,
    hasSort: boolean,
    hasBrand: boolean,
    hasMinPrice: boolean,
    hasMaxPrice: boolean,
    hasAvailability: boolean,
  ) => {
    const client = await serverCommerceClient();
    try {
      const route = await client.call('storefront.route', { query: { path } });
      if (route.kind === 'redirect') permanentRedirect(route.redirectPath!);
      if (!route.resourceId) {
        await tryLegacyBlogRedirect(client, path);
        notFound();
      }
      const response =
        route.kind === 'product'
          ? hasPage || hasSort || hasBrand || hasMinPrice || hasMaxPrice || hasAvailability
            ? notFound()
            : await client.request('storefront.product', {
                params: { id: route.resourceId },
                ...(hasSelected ? { query: { selectedSkuId: selected } } : {}),
              })
          : hasSelected || !/^[1-9][0-9]{0,3}$/.test(page) || (route.kind === 'brand' && hasBrand)
            ? notFound()
            : await client.request(
                route.kind === 'category' ? 'storefront.category' : 'storefront.brand',
                {
                  params: { id: route.resourceId },
                  query: {
                    page: Number(page),
                    ...(sort ? { sort } : {}),
                    ...(route.kind === 'category' && brandId ? { brandId } : {}),
                    ...(minPriceToman
                      ? { minPriceIrr: (BigInt(minPriceToman) * 10n).toString() }
                      : {}),
                    ...(maxPriceToman
                      ? { maxPriceIrr: (BigInt(maxPriceToman) * 10n).toString() }
                      : {}),
                    ...(inStockOnly ? { availability: 'inStock' as const } : {}),
                  },
                },
              );
      const value = response.body;
      if (value.seo.path !== path) permanentRedirect(value.seo.path);
      return {
        value,
        requestId: response.headers.get('x-request-id') ?? '',
        sort,
        brandId,
        minPriceToman,
        maxPriceToman,
        inStockOnly,
      };
    } catch (error) {
      // Older WordPress article URLs are at the domain root. The commerce
      // resolver can reject these long slugs as 400 before returning a 404.
      // Only the single-segment fallback attempts an article lookup, and a
      // valid commerce route above always takes precedence.
      if (error instanceof CommerceError && (error.status === 404 || error.status === 400)) {
        await tryLegacyBlogRedirect(client, path);
        notFound();
      }
      throw error;
    }
  },
);
async function data(props: Props) {
  const { segments } = await props.params,
    query = await props.searchParams;
  if (
    Object.keys(query).some(
      (key) =>
        ![
          'page',
          'selectedSkuId',
          'sort',
          'brandId',
          'minPriceToman',
          'maxPriceToman',
          'availability',
        ].includes(key),
    ) ||
    Object.values(query).some(Array.isArray)
  )
    notFound();
  const rawSort = typeof query['sort'] === 'string' ? query['sort'] : '';
  if (
    rawSort &&
    rawSort !== 'priceAsc' &&
    rawSort !== 'priceDesc' &&
    rawSort !== 'newest' &&
    rawSort !== 'bestSelling'
  )
    notFound();
  const rawBrandId = typeof query['brandId'] === 'string' ? query['brandId'] : '';
  if (
    rawBrandId &&
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rawBrandId)
  )
    notFound();
  const minPriceToman = typeof query['minPriceToman'] === 'string' ? query['minPriceToman'] : '';
  const maxPriceToman = typeof query['maxPriceToman'] === 'string' ? query['maxPriceToman'] : '';
  const availability = typeof query['availability'] === 'string' ? query['availability'] : '';
  if (
    (minPriceToman && !/^[0-9]{1,37}$/.test(minPriceToman)) ||
    (maxPriceToman && !/^[0-9]{1,37}$/.test(maxPriceToman)) ||
    (minPriceToman && maxPriceToman && BigInt(minPriceToman) > BigInt(maxPriceToman)) ||
    !['', 'inStock'].includes(availability)
  )
    notFound();
  const sort = rawSort as DiscoveryPriceSort;
  const brandId = rawBrandId.toLowerCase();
  return load(
    publicPath(segments),
    typeof query['page'] === 'string' ? query['page'] : '1',
    typeof query['selectedSkuId'] === 'string' ? query['selectedSkuId'] : '',
    sort,
    brandId,
    minPriceToman,
    maxPriceToman,
    availability === 'inStock',
    query['page'] !== undefined,
    query['selectedSkuId'] !== undefined,
    query['sort'] !== undefined,
    query['brandId'] !== undefined,
    query['minPriceToman'] !== undefined,
    query['maxPriceToman'] !== undefined,
    query['availability'] !== undefined,
  );
}
export async function generateMetadata(props: Props): Promise<Metadata> {
  if (loadStorefrontConfig().renderMode === 'client')
    return { title: 'Daromarket local CSR', robots: { index: false, follow: false } };
  try {
    const { value } = await data(props);
    return {
      title: value.seo.title,
      description: value.seo.description,
      robots: { index: loadStorefrontConfig().indexable && value.seo.indexable, follow: true },
      alternates: { canonical: loadStorefrontConfig().publicOrigin + value.seo.canonicalPath },
    };
  } catch (error) {
    // A route whose authoritative commerce read failed must never retain the root layout's
    // indexable metadata while Next streams the error boundary.
    if (error instanceof CommerceError && error.status >= 500)
      return {
        title: 'دارومارکت — خطای موقت',
        robots: { index: false, follow: false },
      };
    throw error;
  }
}
export default async function Page(props: Props) {
  if (loadStorefrontConfig().renderMode === 'client') {
    const { segments } = await props.params;
    const path = publicPath(segments);
    return (
      <StorefrontShell currentPath={path}>
        <StorefrontDocumentClient path={path} />
      </StorefrontShell>
    );
  }
  const { value, requestId, sort, brandId, minPriceToman, maxPriceToman, inStockOnly } =
    await data(props);
  return (
    <StorefrontShell currentPath={value.seo.path}>
      {'product' in value ? (
        <>
          <ProductContent data={value} />
          {value.structuredData.map((json, i) => (
            <script
              key={i}
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify(json)
                  .replaceAll('<', '\\u003c')
                  .replaceAll('\u2028', '\\u2028')
                  .replaceAll('\u2029', '\\u2029'),
              }}
            />
          ))}
        </>
      ) : 'category' in value ? (
        <CategoryContent
          data={value}
          requestId={requestId}
          sort={sort}
          brandId={brandId}
          minPriceToman={minPriceToman}
          maxPriceToman={maxPriceToman}
          inStockOnly={inStockOnly}
        />
      ) : (
        <BrandContent
          data={value}
          requestId={requestId}
          sort={sort}
          minPriceToman={minPriceToman}
          maxPriceToman={maxPriceToman}
          inStockOnly={inStockOnly}
        />
      )}
    </StorefrontShell>
  );
}
