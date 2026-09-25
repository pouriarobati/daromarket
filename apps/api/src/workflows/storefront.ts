import { now, type TransactionContext } from '../foundation/transaction.js';
import type { Schemas } from '../foundation/records.js';
import { DomainError, requiredRow } from '../foundation/domain-error.js';
import { getProduct } from '../modules/catalog/application.js';
import * as catalog from '../modules/catalog/reads.js';
import { mediaRefs } from '../modules/catalog/media.js';
import { mediaViews } from '../modules/media/application.js';
import {
  getBrand,
  getCategory,
  brandSummaries,
  ancestors,
  descendants,
  activeBrands,
  activeCategories,
} from '../modules/taxonomy/application.js';
import { currentPrices } from '../modules/pricing/application.js';
import { effectivePromotions } from '../modules/promotion/application.js';
import { availability } from '../modules/inventory/application.js';
import { searchProductIds } from '../modules/search/application.js';
import * as merchandising from '../modules/merchandising/application.js';
import {
  findRoute,
  ownerRoute,
  ownerRoutes,
  routeRecord,
  seoView,
  sitemapCounts as readSitemapCounts,
  sitemapRoutes as readSitemapRoutes,
  type RouteRecord,
  type SitemapKind,
} from '../modules/seo/application.js';
import type { SecurityConfig } from '../config/security.js';
export async function ownerFacts(
  tx: TransactionContext,
  route: RouteRecord,
): Promise<{ title: string; description: string | null; visible: boolean; version: string }> {
  if (!route.owner_id) throw new DomainError('ResourceNotFound');
  if (route.kind === 'product') {
    const p = await getProduct(tx, route.owner_id);
    return {
      title: p.title,
      description: p.shortDescription,
      visible: p.status === 'published',
      version: p.version,
    };
  }
  if (route.kind === 'category') {
    const c = await getCategory(tx, route.owner_id);
    return {
      title: c.name,
      description: c.description,
      visible: c.status === 'active',
      version: c.version,
    };
  }
  if (route.kind === 'brand') {
    const b = await getBrand(tx, route.owner_id);
    return {
      title: b.name,
      description: b.description,
      visible: b.status === 'active',
      version: b.version,
    };
  }
  throw new DomainError('ResourceNotFound');
}
export async function resolveRoute(
  tx: TransactionContext,
  path: string,
): Promise<Schemas['RouteView']> {
  let route = await findRoute(tx, path);
  let redirect = false;
  if (route.kind === 'redirect') {
    route = await routeRecord(tx, route.target_route_id!);
    redirect = true;
  }
  const facts = await ownerFacts(tx, route);
  if (!facts.visible || route.status !== 'active') throw new DomainError('ResourceNotFound');
  return {
    kind: redirect ? 'redirect' : route.kind,
    resourceId: redirect ? null : route.owner_id,
    redirectPath: redirect ? route.normalized_path : null,
    statusCode: redirect ? 308 : 200,
    seo: await seoView(tx, route, facts.title, facts.description, true),
  };
}
async function breadcrumb(
  tx: TransactionContext,
  id: string | null,
): Promise<Schemas['ProductPage']['breadcrumb']> {
  if (!id) return [];
  const categories = await ancestors(tx, id),
    routes = await ownerRoutes(
      tx,
      'category',
      categories.map((c) => c.id),
    );
  return categories.flatMap((c) => {
    const r = routes.get(c.id);
    return r ? [{ label: c.name, path: r.normalized_path }] : [];
  });
}
async function facts(tx: TransactionContext, ids: string[], config: SecurityConfig) {
  const products = await catalog.products(tx, ids);
  if (products.some((p) => p.status !== 'published')) throw new DomainError('ResourceNotFound');
  const skus = (await catalog.skus(tx, ids)).filter((s) => s.status === 'enabled'),
    skuIds = skus.map((s) => s.id);
  const priceList = await currentPrices(tx, skuIds),
    prices = new Map(priceList.map((p) => [p.skuId, p])),
    promotions = await effectivePromotions(
      tx,
      priceList,
      priceList[0]?.evaluatedAt ?? '1970-01-01T00:00:00.000Z',
    ),
    stock = await availability(tx, skuIds);
  const brands = new Map(
    (
      await brandSummaries(tx, [
        ...new Set(products.flatMap((p) => (p.brandId ? [p.brandId] : []))),
      ])
    ).map((b) => [b.id, b]),
  );
  const routes = await ownerRoutes(tx, 'product', ids),
    refs = await mediaRefs(tx, ids),
    images = await mediaViews(tx, [...new Set(refs.map((r) => r.assetId))], config.mediaOrigin);
  const offers = new Map<string, Schemas['ProductPage']['skus']>();
  for (const p of products)
    offers.set(
      p.id,
      skus
        .filter((s) => s.productId === p.id)
        .map((s) => {
          const price = prices.get(s.id)!;
          return {
            id: s.id,
            options: s.options,
            offer: {
              skuId: s.id,
              saleEligibilityStatus: p.saleEligibilityStatus,
              priceBasis: 'base_sellable',
              taxStatus: 'not_calculated',
              consumerPayable: null,
              purchasable: false,
              issues: [
                'checkout.not_enabled',
                ...(p.saleEligibilityStatus === 'approved' ? [] : ['sale.not_approved']),
              ],
              selling: price.selling,
              comparison: price.comparison,
              promotion: promotions.get(s.id) ?? null,
              availability: stock.get(s.id) ?? 'unknown',
              evaluatedAt: price.evaluatedAt,
            },
          };
        }),
    );
  const media = new Map<string, Schemas['MediaView'][]>();
  for (const id of ids)
    media.set(
      id,
      refs
        .filter((r) => r.productId === id)
        .map((r) => ({ ...requiredRow(images.get(r.assetId)), alt: r.alt })),
    );
  return { products, brands, routes, offers, media };
}

async function selectedBrand(
  tx: TransactionContext,
  brandId?: string,
): Promise<{ id: string; name: string } | null> {
  if (!brandId) return null;
  const brand = await getBrand(tx, brandId);
  if (brand.status !== 'active') throw new DomainError('ValidationError');
  return { id: brand.id, name: brand.name };
}

async function brandFacet(
  tx: TransactionContext,
  counts: Array<{ brandId: string; count: number }>,
  selected: { id: string; name: string } | null,
): Promise<Schemas['BrandFacet']> {
  const names = new Map(
    (await brandSummaries(tx, [...new Set(counts.map((item) => item.brandId))])).map((brand) => [
      brand.id,
      brand.name,
    ]),
  );
  if (selected) names.set(selected.id, selected.name);
  const countById = new Map(counts.map((item) => [item.brandId, item.count]));
  const values = [...names]
    .map(([brandId, name]) => ({ brandId, name, count: countById.get(brandId) ?? 0 }))
    .filter((item) => item.count > 0 || item.brandId === selected?.id)
    .sort((a, b) =>
      a.name === b.name ? a.brandId.localeCompare(b.brandId) : a.name < b.name ? -1 : 1,
    );
  if (values.length > 100) throw new DomainError('ServiceUnavailable');
  return { values };
}

async function selectedCategory(
  tx: TransactionContext,
  categoryId?: string,
): Promise<{ id: string; name: string } | null> {
  if (!categoryId) return null;
  const category = (await activeCategories(tx)).find((item) => item.id === categoryId);
  if (!category) throw new DomainError('ValidationError');
  return { id: category.id, name: category.name };
}

async function categoryFacet(
  tx: TransactionContext,
  counts: Array<{ categoryId: string; count: number }>,
  selected: { id: string; name: string } | null,
): Promise<Schemas['CategoryFacet']> {
  const ids = [...new Set(counts.map((item) => item.categoryId))];
  const names = new Map(
    (await activeCategories(tx))
      .filter((item) => ids.includes(item.id))
      .map((item) => [item.id, item.name]),
  );
  if (selected) names.set(selected.id, selected.name);
  const countById = new Map(counts.map((item) => [item.categoryId, item.count]));
  const values = [...names]
    .map(([categoryId, name]) => ({
      categoryId,
      name,
      count: countById.get(categoryId) ?? 0,
    }))
    .filter((item) => item.count > 0 || item.categoryId === selected?.id)
    .sort((a, b) =>
      a.name === b.name ? a.categoryId.localeCompare(b.categoryId) : a.name < b.name ? -1 : 1,
    );
  if (values.length > 100) throw new DomainError('ServiceUnavailable');
  return { values };
}

function productCards(
  ids: string[],
  f: Awaited<ReturnType<typeof facts>>,
): Schemas['ProductCard'][] {
  return ids.map((id) => {
    const p = requiredRow(f.products.find((product) => product.id === id));
    const offers = (f.offers.get(id) ?? [])
      .map((sku) => sku.offer)
      .sort((a, b) => {
        if (a.selling === null) return b.selling === null ? a.skuId.localeCompare(b.skuId) : 1;
        if (b.selling === null) return -1;
        const x = BigInt(a.selling.minor);
        const y = BigInt(b.selling.minor);
        return x === y ? a.skuId.localeCompare(b.skuId) : x < y ? -1 : 1;
      });
    return {
      id,
      title: p.title,
      path: requiredRow(f.routes.get(id)).normalized_path,
      media: f.media.get(id)?.[0] ?? null,
      brand: p.brandId ? (f.brands.get(p.brandId) ?? null) : null,
      offer: offers[0] ?? null,
    };
  });
}

async function homeBrandItems(
  tx: TransactionContext,
  ids: string[],
  limit: number,
): Promise<Schemas['HomeBrandView'][]> {
  const all = await activeBrands(tx);
  const byId = new Map(all.map((item) => [item.id, item]));
  const selected = (
    ids.length ? ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])) : all
  ).slice(0, limit);
  const routes = await ownerRoutes(
    tx,
    'brand',
    selected.map((item) => item.id),
  );
  return selected.flatMap((item) => {
    const route = routes.get(item.id);
    return route ? [{ id: item.id, name: item.name, path: route.normalized_path }] : [];
  });
}

async function homeCategoryItems(
  tx: TransactionContext,
  ids: string[],
  limit: number,
): Promise<Schemas['HomeCategoryView'][]> {
  const all = await activeCategories(tx);
  const byId = new Map(all.map((item) => [item.id, item]));
  const selected = (
    ids.length ? ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])) : all
  ).slice(0, limit);
  const routes = await ownerRoutes(
    tx,
    'category',
    selected.map((item) => item.id),
  );
  return selected.flatMap((item) => {
    const route = routes.get(item.id);
    return route
      ? [{ id: item.id, name: item.name, path: route.normalized_path, parentId: item.parentId }]
      : [];
  });
}

async function bannerTargetPath(
  tx: TransactionContext,
  banner: Schemas['MerchandisingBannerAdmin'],
): Promise<string | null> {
  if (banner.targetMode === 'link') return banner.targetPath;
  if (!banner.dynamicTargetType || !banner.dynamicTargetId) return null;
  if (banner.dynamicTargetType === 'product_collection') {
    const collection = await merchandising.getCollection(tx, banner.dynamicTargetId);
    return collection.status === 'active' && collection.displayName
      ? '/collection/' + collection.id + '/'
      : null;
  }
  const ownerType =
    banner.dynamicTargetType === 'brand'
      ? 'brand'
      : banner.dynamicTargetType === 'product'
        ? 'product'
        : 'category';
  if (ownerType === 'brand') {
    if ((await getBrand(tx, banner.dynamicTargetId)).status !== 'active') return null;
  } else if (ownerType === 'product') {
    if ((await getProduct(tx, banner.dynamicTargetId)).status !== 'published') return null;
  } else {
    const category = await getCategory(tx, banner.dynamicTargetId);
    if (category.status !== 'active') return null;
    if (banner.dynamicTargetType === 'category' && category.parentId !== null) return null;
    if (banner.dynamicTargetType === 'subcategory' && category.parentId === null) return null;
  }
  return (await ownerRoute(tx, ownerType, banner.dynamicTargetId))?.normalized_path ?? null;
}

async function homeBannerItems(
  tx: TransactionContext,
  ids: string[],
  config: SecurityConfig,
): Promise<Schemas['HomeBannerView'][]> {
  const banners = await Promise.all(ids.map((id) => merchandising.getBanner(tx, id)));
  const assetIds = banners.flatMap((banner) => (banner.mediaAssetId ? [banner.mediaAssetId] : []));
  const views = await mediaViews(tx, assetIds, config.mediaOrigin);
  const resolved = await Promise.all(
    banners.map(async (banner) => {
      if (banner.status !== 'active' || !banner.mediaAssetId) return null;
      const view = views.get(banner.mediaAssetId);
      if (!view) return null;
      return {
        id: banner.id,
        title: banner.title,
        targetPath: await bannerTargetPath(tx, banner),
        ratio: banner.ratio,
        media: { ...view, alt: banner.altText },
      };
    }),
  );
  return resolved.filter((item): item is Schemas['HomeBannerView'] => item !== null);
}

async function landingItemTargetPath(tx: TransactionContext, item: Schemas['MerchandisingLandingItemAdmin']): Promise<string | null> {
  if(item.targetType==='product_collection'){
    const c=await merchandising.getCollection(tx,item.targetId);
    return c.status==='active'&&c.displayName?'/collection/'+c.id+'/':null;
  }
  if(item.targetType==='brand'){
    if((await getBrand(tx,item.targetId)).status!=='active') return null;
    return (await ownerRoute(tx,'brand',item.targetId))?.normalized_path??null;
  }
  const category=await getCategory(tx,item.targetId);
  if(category.status!=='active'||category.parentId!==null) return null;
  return (await ownerRoute(tx,'category',item.targetId))?.normalized_path??null;
}

async function homeLandingItems(tx: TransactionContext, ids: string[], config: SecurityConfig): Promise<Schemas['HomeLandingView'][]> {
  const rows=await Promise.all(ids.map(id=>merchandising.getLanding(tx,id)));
  const active=rows.filter(row=>row.status==='active');
  const assetIds=active.flatMap(row=>row.items.map(item=>item.mediaAssetId));
  const views=await mediaViews(tx,assetIds,config.mediaOrigin);
  const result:Schemas['HomeLandingView'][]=[];
  for(const row of active) for(const item of row.items){
    const media=views.get(item.mediaAssetId),targetPath=await landingItemTargetPath(tx,item);
    if(!media||!targetPath) continue;
    result.push({id:item.id,title:item.title??row.displayName??row.adminName,subtitle:null,targetPath,media:{...media,alt:item.title??row.displayName??row.adminName}});
  }
  return result;
}

export async function homePage(
  tx: TransactionContext,
  config: SecurityConfig,
): Promise<Schemas['HomePageView']> {
  const sections = await merchandising.publishedHomeSections(tx);

  const resolved: Schemas['HomeSectionView'][] = [];
  for (const section of sections) {
    const maxItems = Math.min(section.maxItems ?? 20, 100);
    const base: Schemas['HomeSectionView'] = {
      sectionType: section.sectionType,
      title: section.title,
      products: [],
      banners: [],
      landings: [],
      brands: [],
      categories: [],
      collectionVisual: null,
    };

    if (section.sectionType === 'product_collection' && section.productCollectionId) {
      const ids = await merchandising.resolveCollectionProductIds(
        tx,
        section.productCollectionId,
        maxItems,
      );
      base.products = ids.length ? productCards(ids, await facts(tx, ids, config)) : [];
      const collection = await merchandising.getCollection(tx, section.productCollectionId);
      const leadMedia = collection.leadMediaAssetId ? (await mediaViews(tx, [collection.leadMediaAssetId], config.mediaOrigin)).get(collection.leadMediaAssetId) ?? null : null;
      base.collectionVisual = { backgroundType: collection.backgroundType, backgroundColor: collection.backgroundColor, gradientFrom: collection.gradientFrom, gradientTo: collection.gradientTo, gradientAngle: collection.gradientAngle, leadMedia };
    } else if (section.sectionType === 'banner_list' && section.bannerListId) {
      const bannerIds = await merchandising.bannerListBannerIds(tx, section.bannerListId);
      base.banners = await homeBannerItems(tx, bannerIds.slice(0, maxItems), config);
    } else if (section.sectionType === 'mega_banner' || section.sectionType === 'banner') {
      base.banners = await homeBannerItems(tx, section.bannerIds.slice(0, maxItems), config);
    } else if (section.sectionType === 'landing_row') {
      base.landings = await homeLandingItems(tx, section.landingIds.slice(0, maxItems), config);
    } else if (section.sectionType === 'brand_row') {
      base.brands = await homeBrandItems(tx, section.brandIds, maxItems);
    } else if (section.sectionType === 'category_row') {
      base.categories = await homeCategoryItems(tx, section.categoryIds, maxItems);
    }
    resolved.push(base);
  }

  return { sections: resolved, evaluatedAt: await now(tx) };
}

export async function collectionPage(
  tx: TransactionContext,
  id: string,
  config: SecurityConfig,
): Promise<Schemas['StorefrontCollectionPage']> {
  const collection = await merchandising.getCollection(tx, id);
  if (collection.status !== 'active' || !collection.displayName)
    throw new DomainError('ResourceNotFound');
  const ids = await merchandising.resolveCollectionProductIds(tx, id, 100);
  return {
    id,
    title: collection.displayName,
    items: ids.length ? productCards(ids, await facts(tx, ids, config)) : [],
    evaluatedAt: await now(tx),
  };
}

export async function productPage(
  tx: TransactionContext,
  id: string,
  config: SecurityConfig,
  selectedSku?: string,
): Promise<Schemas['ProductPage']> {
  const f = await facts(tx, [id], config),
    p = requiredRow(f.products[0]),
    route = requiredRow(f.routes.get(id)),
    skus = f.offers.get(id) ?? [],
    media = f.media.get(id) ?? [],
    brand = p.brandId ? (f.brands.get(p.brandId) ?? null) : null;
  if (selectedSku && !skus.some((s) => s.id === selectedSku))
    throw new DomainError('ValidationError');
  const seo = await seoView(tx, route, p.title, p.shortDescription, true),
    crumbs = await breadcrumb(tx, p.primaryCategoryId);
  const structuredData: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.title,
      url: config.publicOrigin + seo.canonicalPath,
      ...(media.length ? { image: media.map((m) => m.derivatives[0]!.url) } : {}),
      ...(brand ? { brand: { '@type': 'Brand', name: brand.name } } : {}),
    },
  ];
  if (crumbs.length)
    structuredData.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((c, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: c.label,
        item: config.publicOrigin + c.path,
      })),
    });
  return {
    product: {
      id,
      title: p.title,
      shortDescription: p.shortDescription,
      body: p.body,
      attributes: p.attributes,
      brand,
    },
    options: [],
    skus,
    media,
    breadcrumb: crumbs,
    seo,
    structuredData,
    evaluatedAt: await now(tx),
  };
}
export async function categoryPage(
  tx: TransactionContext,
  id: string,
  config: SecurityConfig,
  page = 1,
  pageSize = 24,
  sort?: 'priceAsc' | 'priceDesc',
  brandId?: string,
): Promise<Schemas['CategoryPage']> {
  const category = await getCategory(tx, id);
  if (category.status !== 'active') throw new DomainError('ResourceNotFound');
  const route = await ownerRoute(tx, 'category', id);
  if (!route) throw new DomainError('ResourceNotFound');
  const selected = await selectedBrand(tx, brandId);
  const { total, ids, brandCounts } = await catalog.categoryProductIds(
      tx,
      await descendants(tx, id),
      page,
      pageSize,
      sort,
      selected?.id,
    ),
    f = await facts(tx, ids, config),
    items = productCards(ids, f);
  const seo = await seoView(tx, route, category.name, category.description, true);
  const queryParts: string[] = [];
  if (selected) queryParts.push('brandId=' + selected.id);
  if (sort) queryParts.push('sort=' + sort);
  if (selected || sort) seo.indexable = false;
  if (page > 1) {
    queryParts.push('page=' + page);
    seo.title += ' — ' + page;
  }
  if (queryParts.length) seo.canonicalPath += '?' + queryParts.join('&');
  return {
    items,
    pageInfo: { page, pageSize, total, pageCount: Math.ceil(total / pageSize) },
    evaluatedAt: await now(tx),
    category: { id, name: category.name },
    breadcrumb: await breadcrumb(tx, id),
    facets: [],
    brandFacet: await brandFacet(tx, brandCounts, selected),
    seo,
  };
}

export async function brandPage(
  tx: TransactionContext,
  id: string,
  config: SecurityConfig,
  page = 1,
  pageSize = 24,
  sort?: 'priceAsc' | 'priceDesc',
): Promise<Schemas['BrandPage']> {
  const brand = await getBrand(tx, id);
  if (brand.status !== 'active') throw new DomainError('ResourceNotFound');
  const route = await ownerRoute(tx, 'brand', id);
  if (!route) throw new DomainError('ResourceNotFound');
  const { total, ids } = await catalog.brandProductIds(tx, id, page, pageSize, sort);
  const items = productCards(ids, await facts(tx, ids, config));
  const seo = await seoView(tx, route, brand.name, brand.description, true);
  if (sort) {
    seo.indexable = false;
    seo.canonicalPath += '?sort=' + sort;
  }
  if (page > 1) {
    seo.canonicalPath += (sort ? '&' : '?') + 'page=' + page;
    seo.title += ' — ' + page;
  }
  return {
    items,
    pageInfo: { page, pageSize, total, pageCount: Math.ceil(total / pageSize) },
    evaluatedAt: await now(tx),
    brand: { id, name: brand.name },
    facets: [],
    seo,
  };
}

export async function searchPage(
  tx: TransactionContext,
  query: string,
  config: SecurityConfig,
  page = 1,
  pageSize = 24,
  sort?: 'priceAsc' | 'priceDesc' | 'newest',
  brandId?: string,
  categoryId?: string,
  minPriceIrr?: string,
  maxPriceIrr?: string,
  inStockOnly = false,
): Promise<Schemas['SearchPage']> {
  const selectedBrandValue = await selectedBrand(tx, brandId);
  const selectedCategoryValue = await selectedCategory(tx, categoryId);
  const result = await searchProductIds(
    tx,
    query,
    page,
    pageSize,
    sort,
    selectedBrandValue?.id,
    selectedCategoryValue?.id,
    minPriceIrr,
    maxPriceIrr,
    inStockOnly,
  );
  const items = result.ids.length
    ? productCards(result.ids, await facts(tx, result.ids, config))
    : [];
  return {
    items,
    pageInfo: {
      page,
      pageSize,
      total: result.total,
      pageCount: Math.ceil(result.total / pageSize),
    },
    evaluatedAt: await now(tx),
    query,
    normalizedQuery: result.normalizedQuery,
    queryState: result.queryState,
    facets: [],
    brandFacet: await brandFacet(tx, result.brandCounts, selectedBrandValue),
    categoryFacet: await categoryFacet(tx, result.categoryCounts, selectedCategoryValue),
  };
}

export async function sitemapSummary(tx: TransactionContext): Promise<Schemas['SitemapSummary']> {
  return {
    counts: await readSitemapCounts(tx),
    evaluatedAt: await now(tx),
  };
}

export async function sitemapRoutePage(
  tx: TransactionContext,
  kind: SitemapKind,
  page = 1,
  pageSize = 10000,
): Promise<Schemas['SitemapRoutePage']> {
  const result = await readSitemapRoutes(tx, kind, page, pageSize);
  return {
    kind,
    items: result.paths.map((path) => ({ path })),
    pageInfo: {
      page,
      pageSize,
      total: result.total,
      pageCount: Math.ceil(result.total / pageSize),
    },
    evaluatedAt: await now(tx),
  };
}

export async function navigation(tx: TransactionContext): Promise<Schemas['NavigationView']> {
  const categories = await activeCategories(tx);
  const brands = await activeBrands(tx);
  const categoryRoutes = await ownerRoutes(
    tx,
    'category',
    categories.map((c) => c.id),
  );
  const brandRoutes = await ownerRoutes(
    tx,
    'brand',
    brands.map((b) => b.id),
  );
  const visibleCategories = categories.flatMap((c) => {
    const r = categoryRoutes.get(c.id);
    return r ? [{ ...c, path: r.normalized_path }] : [];
  });
  const visibleBrands = brands.flatMap((b) => {
    const r = brandRoutes.get(b.id);
    return r ? [{ ...b, path: r.normalized_path }] : [];
  });
  if (visibleCategories.length + visibleBrands.length > 500)
    throw new DomainError('ServiceUnavailable');
  return {
    categories: visibleCategories,
    brands: visibleBrands,
    links: [],
    evaluatedAt: await now(tx),
  };
}
