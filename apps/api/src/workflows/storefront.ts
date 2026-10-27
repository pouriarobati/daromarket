import {
  HOMEPAGE_COMPOSITION_POLICY,
  homepageCompositionExcess,
  homepageCompositionUsage,
  homepageSectionEffectiveLimit,
} from '@daromarket/api-contracts';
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
  activeBrandSummaries,
  activeCategorySummaries,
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
import * as reviews from '../modules/reviews/application.js';
import * as contentWorkflow from './content.js';
import { operationalKillSwitchActive } from '../modules/feature-flags/application.js';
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
import { boundedWithSelection } from './discovery-bounds.js';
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
      visible: p.active,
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
async function facts(
  tx: TransactionContext,
  ids: string[],
  config: SecurityConfig,
  preloaded: Schemas['ProductAdmin'][] = [],
) {
  const preloadedIds = new Set(preloaded.map((product) => product.id));
  const missingIds = ids.filter((id) => !preloadedIds.has(id));
  const products = [
    ...preloaded,
    ...(missingIds.length ? await catalog.products(tx, missingIds) : []),
  ];
  if (products.some((p) => !p.active)) throw new DomainError('ResourceNotFound');
  const skus = (await catalog.skus(tx, ids)).filter((s) => s.status === 'enabled'),
    skuIds = skus.map((s) => s.id);
  const priceList = await currentPrices(tx, skuIds),
    prices = new Map(priceList.map((p) => [p.skuId, p])),
    purchaseFacts = await catalog.purchaseSkuFacts(tx, skuIds),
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
              priceBasis: 'base_sellable',
              taxStatus: 'not_calculated',
              consumerPayable: null,
              purchasable: false,
              saleChannel:
                purchaseFacts.get(s.id)?.effectiveSaleChannel === 'online_and_in_store'
                  ? 'online_and_in_store'
                  : 'in_store_only',
              cartEligible:
                purchaseFacts.get(s.id)?.productActive === true &&
                purchaseFacts.get(s.id)?.effectiveSaleChannel === 'online_and_in_store' &&
                s.status === 'enabled' &&
                price.selling !== null &&
                stock.get(s.id) === 'available',
              cartIssues: [
                ...(purchaseFacts.get(s.id)?.effectiveSaleChannel === 'in_store_only'
                  ? ['product.in_store_only' as const]
                  : []),
                ...(price.selling ? [] : ['price.unavailable' as const]),
                ...(stock.get(s.id) === 'available' ? [] : ['inventory.unavailable' as const]),
              ],
              issues: ['checkout.quote_required'],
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
  const mediaPresets = new Map<string, Schemas['MediaPresentationPreset']>();
  for (const id of ids) {
    const productRefs = refs.filter((r) => r.productId === id);
    media.set(
      id,
      productRefs.map((r) => ({ ...requiredRow(images.get(r.assetId)), alt: r.alt })),
    );
    mediaPresets.set(id, productRefs[0]?.presentationPreset ?? 'auto');
  }
  return { products, brands, routes, offers, media, mediaPresets };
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
  const selectedValue = values.find((value) => value.brandId === selected?.id);
  return boundedWithSelection(values, selectedValue);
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
  const selectedValue = values.find((value) => value.categoryId === selected?.id);
  return boundedWithSelection(values, selectedValue);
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
      mediaPreset: f.mediaPresets.get(id) ?? 'auto',
      brand: p.brandId ? (f.brands.get(p.brandId) ?? null) : null,
      offer: offers[0] ?? null,
    };
  });
}

async function homeBrandItems(
  tx: TransactionContext,
  ids: string[],
  limit: number,
  all: Awaited<ReturnType<typeof activeBrands>>,
  origin: string,
): Promise<Schemas['HomeBrandView'][]> {
  const byId = new Map(all.map((item) => [item.id, item]));
  const selected = (
    ids.length ? ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])) : all
  ).slice(0, limit);
  const routes = await ownerRoutes(
    tx,
    'brand',
    selected.map((item) => item.id),
  );
  const images = await mediaViews(
    tx,
    selected.flatMap((item) => (item.mediaAssetId ? [item.mediaAssetId] : [])),
    origin,
  );
  return selected.flatMap((item) => {
    const route = routes.get(item.id);
    return route
      ? [
          {
            id: item.id,
            name: item.name,
            path: route.normalized_path,
            media: item.mediaAssetId ? (images.get(item.mediaAssetId) ?? null) : null,
          },
        ]
      : [];
  });
}

async function homeCategoryItems(
  tx: TransactionContext,
  ids: string[],
  limit: number,
  all: Awaited<ReturnType<typeof activeCategories>>,
  origin: string,
): Promise<Schemas['HomeCategoryView'][]> {
  const byId = new Map(all.map((item) => [item.id, item]));
  const selected = (
    ids.length ? ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])) : all
  ).slice(0, limit);
  const routes = await ownerRoutes(
    tx,
    'category',
    selected.map((item) => item.id),
  );
  const images = await mediaViews(
    tx,
    selected.flatMap((item) => (item.mediaAssetId ? [item.mediaAssetId] : [])),
    origin,
  );
  return selected.flatMap((item) => {
    const route = routes.get(item.id);
    return route
      ? [
          {
            id: item.id,
            name: item.name,
            path: route.normalized_path,
            parentId: item.parentId,
            media: item.mediaAssetId ? (images.get(item.mediaAssetId) ?? null) : null,
          },
        ]
      : [];
  });
}

type HomeDynamicTarget = {
  key: string;
  targetType: 'product_collection' | 'brand' | 'product' | 'category' | 'subcategory';
  targetId: string;
};

async function homeDynamicTargetPaths(
  tx: TransactionContext,
  targets: readonly HomeDynamicTarget[],
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const uniqueIds = (type: HomeDynamicTarget['targetType']) => [
    ...new Set(targets.filter((item) => item.targetType === type).map((item) => item.targetId)),
  ];

  const collectionIds = uniqueIds('product_collection');
  const productIds = uniqueIds('product');
  const brandIds = uniqueIds('brand');
  const categoryIds = [...new Set([...uniqueIds('category'), ...uniqueIds('subcategory')])];

  const [collections, products, brands, categories, productRoutes, brandRoutes, categoryRoutes] =
    await Promise.all([
      merchandising.collectionPresentations(tx, collectionIds),
      productIds.length ? catalog.products(tx, productIds) : Promise.resolve([]),
      activeBrandSummaries(tx, brandIds),
      activeCategorySummaries(tx, categoryIds),
      ownerRoutes(tx, 'product', productIds),
      ownerRoutes(tx, 'brand', brandIds),
      ownerRoutes(tx, 'category', categoryIds),
    ]);

  const productActive = new Map(products.map((item) => [item.id, item.active]));
  const activeBrandIds = new Set(brands.map((item) => item.id));
  const activeCategoryParents = new Map(categories.map((item) => [item.id, item.parentId]));

  for (const target of targets) {
    if (target.targetType === 'product_collection') {
      const collection = collections.get(target.targetId);
      if (collection?.status === 'active' && collection.displayName)
        result.set(target.key, '/collection/' + target.targetId + '/');
      continue;
    }
    if (target.targetType === 'product') {
      const route = productRoutes.get(target.targetId);
      if (productActive.get(target.targetId) === true && route)
        result.set(target.key, route.normalized_path);
      continue;
    }
    if (target.targetType === 'brand') {
      const route = brandRoutes.get(target.targetId);
      if (activeBrandIds.has(target.targetId) && route)
        result.set(target.key, route.normalized_path);
      continue;
    }
    const parentId = activeCategoryParents.get(target.targetId);
    const route = categoryRoutes.get(target.targetId);
    const shapeMatches =
      target.targetType === 'category'
        ? parentId === null
        : parentId !== undefined && parentId !== null;
    if (shapeMatches && route) result.set(target.key, route.normalized_path);
  }
  return result;
}

async function homeBannerItems(
  tx: TransactionContext,
  ids: string[],
  config: SecurityConfig,
): Promise<Schemas['HomeBannerView'][]> {
  const byId = await merchandising.getBanners(tx, ids);
  const banners = ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  const assetIds = banners.flatMap((banner) =>
    [banner.mediaAssetId, banner.mobileMediaAssetId].filter((id): id is string => Boolean(id)),
  );
  const views = await mediaViews(tx, assetIds, config.mediaOrigin);
  const dynamicTargets: HomeDynamicTarget[] = banners.flatMap((banner) =>
    banner.targetMode === 'dynamic' && banner.dynamicTargetType && banner.dynamicTargetId
      ? [{ key: banner.id, targetType: banner.dynamicTargetType, targetId: banner.dynamicTargetId }]
      : [],
  );
  const targetPaths = await homeDynamicTargetPaths(tx, dynamicTargets);
  return banners.flatMap((banner) => {
    if (banner.status !== 'active' || !banner.mediaAssetId) return [];
    const view = views.get(banner.mediaAssetId);
    if (!view) return [];
    const targetPath =
      banner.targetMode === 'link' ? banner.targetPath : (targetPaths.get(banner.id) ?? null);
    return [
      {
        id: banner.id,
        title: banner.title,
        targetPath,
        openInNewTab: banner.openInNewTab,
        ratio: banner.ratio,
        media: { ...view, alt: banner.altText },
        mobileMedia: banner.mobileMediaAssetId
          ? (views.get(banner.mobileMediaAssetId) ?? null)
          : null,
      },
    ];
  });
}

async function homeLandingItems(
  tx: TransactionContext,
  ids: string[],
  limit: number,
  config: SecurityConfig,
  byId: Awaited<ReturnType<typeof merchandising.getLandings>>,
): Promise<{
  items: Schemas['HomeLandingView'][];
  visual: Schemas['ProductCollectionVisual'] | null;
  displayStyle: 'default' | 'goal_grid' | 'circle_rail';
}> {
  const rows = ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
  const candidates = rows
    .filter((row) => row.status === 'active')
    .flatMap((row) => row.items.map((item) => ({ row, item })))
    .slice(0, limit);
  const views = await mediaViews(
    tx,
    candidates.map(({ item }) => item.mediaAssetId),
    config.mediaOrigin,
  );
  const targetPaths = await homeDynamicTargetPaths(
    tx,
    candidates
      .filter(({ item }) => item.targetType !== 'external')
      .map(({ item }) => ({
        key: item.id,
        targetType: item.targetType as HomeDynamicTarget['targetType'],
        targetId: item.targetId!,
      })),
  );
  const result: Schemas['HomeLandingView'][] = [];
  for (const { row, item } of candidates) {
    const media = views.get(item.mediaAssetId);
    const targetPath = item.targetType === 'external' ? item.targetUrl : targetPaths.get(item.id);
    if (!media || !targetPath) continue;
    const title = item.title ?? row.displayName ?? row.adminName;
    result.push({
      id: item.id,
      title,
      subtitle: null,
      targetPath,
      openInNewTab: item.openInNewTab,
      background: item.background,
      media: { ...media, alt: title },
    });
  }
  const visualSource = rows.find((row) => row.status === 'active');
  const visual: Schemas['ProductCollectionVisual'] | null = visualSource
    ? {
        backgroundType: visualSource.backgroundType,
        backgroundColor: visualSource.backgroundColor,
        gradientFrom: visualSource.gradientFrom,
        gradientTo: visualSource.gradientTo,
        gradientAngle: visualSource.gradientAngle,
        leadMedia: null,
      }
    : null;
  return { items: result, visual, displayStyle: visualSource?.displayStyle ?? 'default' };
}

export async function homePage(
  tx: TransactionContext,
  config: SecurityConfig,
  previewSections?: Schemas['HomeSectionAdmin'][],
): Promise<Schemas['HomePageView']> {
  const sections =
    previewSections?.filter((section) => section.enabled) ??
    (await merchandising.publishedHomeSections(tx));
  const landingIds = [...new Set(sections.flatMap((section) => section.landingIds))];
  const landingById: Awaited<ReturnType<typeof merchandising.getLandings>> = landingIds.length
    ? await merchandising.getLandings(tx, landingIds)
    : new Map<string, Schemas['MerchandisingLandingAdmin']>();
  const landingItemCount = (section: Schemas['HomeSectionAdmin']) =>
    section.landingIds.reduce((total, id) => {
      const landing = landingById.get(id);
      return total + (landing?.status === 'active' ? landing.items.length : 0);
    }, 0);
  const compositionExcess = homepageCompositionExcess(
    homepageCompositionUsage(
      sections.map((section) => ({
        sectionType: section.sectionType,
        maxItems: section.maxItems,
        selectedItemCount:
          section.sectionType === 'landing_row'
            ? landingItemCount(section)
            : section.sectionType === 'brand_row'
              ? section.brandIds.length
              : section.sectionType === 'category_row'
                ? section.categoryIds.length
                : section.sectionType === 'readings'
                  ? section.readingArticleIds.length
                  : section.bannerIds.length,
      })),
    ),
  );
  if (compositionExcess)
    throw new DomainError('ServiceUnavailable', {
      reasonCode: 'HomepageCompositionBudgetExceeded',
      ...compositionExcess,
    });

  const limits = new Map(
    sections.map((section) => [
      section.id,
      section.sectionType === 'landing_row'
        ? Math.min(
            landingItemCount(section),
            HOMEPAGE_COMPOSITION_POLICY.sections.landing_row.maxItems,
          )
        : homepageSectionEffectiveLimit(section.sectionType, section.maxItems),
    ]),
  );

  const productIdsBySection = new Map<string, string[]>();
  const collectionIds: string[] = [];
  for (const section of sections) {
    if (section.sectionType !== 'product_collection' || !section.productCollectionId) continue;
    collectionIds.push(section.productCollectionId);
    productIdsBySection.set(
      section.id,
      await merchandising.resolveCollectionProductIds(
        tx,
        section.productCollectionId,
        limits.get(section.id),
      ),
    );
  }

  const allProductIds = [...new Set([...productIdsBySection.values()].flatMap((ids) => ids))];
  const homeFacts = allProductIds.length ? await facts(tx, allProductIds, config) : null;
  const collections = await merchandising.collectionPresentations(tx, collectionIds);
  const leadAssetIds = [...collections.values()].flatMap((collection) =>
    collection.leadMediaAssetId ? [collection.leadMediaAssetId] : [],
  );
  const leadMedia = await mediaViews(tx, leadAssetIds, config.mediaOrigin);
  const homeBrands = sections.some((section) => section.sectionType === 'brand_row')
    ? await activeBrands(tx)
    : [];
  const homeCategories = sections.some((section) => section.sectionType === 'category_row')
    ? await activeCategories(tx)
    : [];
  const bannerIdsByList = await merchandising.bannerListBannerIdsByList(
    tx,
    sections.flatMap((section) => (section.bannerListId ? [section.bannerListId] : [])),
  );

  const resolved: Schemas['HomeSectionView'][] = [];
  for (const section of sections) {
    const maxItems = limits.get(section.id)!;
    const base: Schemas['HomeSectionView'] = {
      sectionType: section.sectionType,
      displayStyle: section.displayStyle ?? 'default',
      title: section.title,
      products: [],
      banners: [],
      landings: [],
      brands: [],
      categories: [],
      articles: [],
      collectionVisual: null,
    };

    if (section.sectionType === 'product_collection' && section.productCollectionId) {
      const ids = productIdsBySection.get(section.id) ?? [];
      base.products = ids.length && homeFacts ? productCards(ids, homeFacts) : [];
      const collection = requiredRow(collections.get(section.productCollectionId));
      if (collection.status === 'active' && collection.displayName)
        base.collectionPath = '/collection/' + section.productCollectionId + '/';
      base.collectionVisual = {
        backgroundType: collection.backgroundType,
        backgroundColor: collection.backgroundColor,
        gradientFrom: collection.gradientFrom,
        gradientTo: collection.gradientTo,
        gradientAngle: collection.gradientAngle,
        leadMedia: collection.leadMediaAssetId
          ? (leadMedia.get(collection.leadMediaAssetId) ?? null)
          : null,
      };
    } else if (section.sectionType === 'banner_list' && section.bannerListId) {
      const bannerIds = bannerIdsByList.get(section.bannerListId) ?? [];
      base.banners = await homeBannerItems(tx, bannerIds.slice(0, maxItems), config);
    } else if (section.sectionType === 'mega_banner' || section.sectionType === 'banner') {
      base.banners = await homeBannerItems(tx, section.bannerIds.slice(0, maxItems), config);
    } else if (section.sectionType === 'landing_row') {
      const landing = await homeLandingItems(tx, section.landingIds, maxItems, config, landingById);
      base.landings = landing.items;
      base.landingVisual = landing.visual;
      base.displayStyle = landing.displayStyle;
    } else if (section.sectionType === 'brand_row') {
      base.brands = await homeBrandItems(
        tx,
        section.brandIds,
        maxItems,
        homeBrands,
        config.mediaOrigin,
      );
    } else if (section.sectionType === 'category_row') {
      base.categories = await homeCategoryItems(
        tx,
        section.categoryIds,
        maxItems,
        homeCategories,
        config.mediaOrigin,
      );
    } else if (section.sectionType === 'readings') {
      base.articles = await contentWorkflow.homeArticleCards(tx, section, maxItems, config);
    }
    resolved.push(base);
  }

  return { sections: resolved, evaluatedAt: await now(tx) };
}

export async function wishlistView(
  tx: TransactionContext,
  version: string,
  ids: string[],
  config: SecurityConfig,
): Promise<Schemas['WishlistView']> {
  return {
    version,
    items: ids.length ? productCards(ids, await facts(tx, ids, config)) : [],
    evaluatedAt: await now(tx),
  };
}

export async function collectionPage(
  tx: TransactionContext,
  id: string,
  config: SecurityConfig,
  page = 1,
): Promise<Schemas['StorefrontCollectionPage']> {
  const collection = await merchandising.getCollection(tx, id);
  if (collection.status !== 'active' || !collection.displayName)
    throw new DomainError('ResourceNotFound');
  if (!Number.isInteger(page) || page < 1 || page > 10000) throw new DomainError('ValidationError');
  const window = await merchandising.resolveCollectionProductIds(tx, id, 25, (page - 1) * 24);
  if (page > 1 && !window.length) throw new DomainError('ResourceNotFound');
  const ids = window.slice(0, 24);
  return {
    id,
    title: collection.displayName,
    pageInfo: { page, hasNextPage: window.length > 24 && page < 10000 },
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
  const seed = await getProduct(tx, id);
  const recommendationsDisabled = await operationalKillSwitchActive(
    tx,
    'ops.kill.storefront.recommendations',
  );
  const related = recommendationsDisabled
    ? { basis: 'none' as const, ids: [] }
    : await catalog.relatedProductIds(tx, id, seed.primaryCategoryId, seed.brandId, 8);
  const f = await facts(tx, [id, ...related.ids], config, [seed]),
    p = requiredRow(f.products.find((product) => product.id === id)),
    route = requiredRow(f.routes.get(id)),
    skus = f.offers.get(id) ?? [],
    media = f.media.get(id) ?? [],
    brand = p.brandId ? (f.brands.get(p.brandId) ?? null) : null,
    brandRoute = brand ? await ownerRoute(tx, 'brand', brand.id) : null,
    brandView = brand
      ? {
          ...brand,
          path:
            brandRoute?.status === 'active' && brandRoute.kind === 'brand'
              ? brandRoute.normalized_path
              : '/search?brandId=' + encodeURIComponent(brand.id),
        }
      : null;
  if (selectedSku && !skus.some((s) => s.id === selectedSku))
    throw new DomainError('ValidationError');
  const seo = await seoView(tx, route, p.title, p.shortDescription, true),
    crumbs = await breadcrumb(tx, p.primaryCategoryId),
    reviewPage = await reviews.publicReviews(tx, id, 1, 5);
  const structuredData: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.title,
      url: config.publicOrigin + seo.canonicalPath,
      ...(media.length ? { image: media.map((m) => m.derivatives[0]!.url) } : {}),
      ...(brand ? { brand: { '@type': 'Brand', name: brand.name } } : {}),
      ...(reviewPage.summary.reviewCount > 0
        ? {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: reviewPage.summary.averageRating,
              reviewCount: reviewPage.summary.reviewCount,
            },
          }
        : {}),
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
      quickView: p.quickView ?? { tags: [], facts: [], benefits: [], labels: [] },
      attributes: p.attributes,
      brand: brandView,
    },
    options: [],
    skus,
    media,
    breadcrumb: crumbs,
    reviews: reviewPage,
    recommendations: {
      strategyVersion: 'related-v1',
      basis: related.basis,
      items: productCards(related.ids, f),
    },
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
  sort?: 'priceAsc' | 'priceDesc' | 'newest' | 'bestSelling',
  brandId?: string,
  minPriceIrr?: string,
  maxPriceIrr?: string,
  inStockOnly = false,
): Promise<Schemas['CategoryPage']> {
  const category = await getCategory(tx, id);
  if (category.status !== 'active') throw new DomainError('ResourceNotFound');
  const route = await ownerRoute(tx, 'category', id);
  if (!route) throw new DomainError('ResourceNotFound');
  const selected = await selectedBrand(tx, brandId);
  const { total, ids, brandCounts, rankingVersion, filters } = await catalog.categoryProductIds(
      tx,
      id,
      await descendants(tx, id),
      page,
      pageSize,
      sort,
      selected?.id,
      minPriceIrr,
      maxPriceIrr,
      inStockOnly,
    ),
    f = await facts(tx, ids, config),
    items = productCards(ids, f);
  const seo = await seoView(tx, route, category.name, category.description, true);
  const queryParts: string[] = [];
  if (selected) queryParts.push('brandId=' + selected.id);
  if (minPriceIrr && BigInt(minPriceIrr) % 10n === 0n)
    queryParts.push('minPriceToman=' + BigInt(minPriceIrr) / 10n);
  if (maxPriceIrr && BigInt(maxPriceIrr) % 10n === 0n)
    queryParts.push('maxPriceToman=' + BigInt(maxPriceIrr) / 10n);
  if (inStockOnly) queryParts.push('availability=inStock');
  if (sort) queryParts.push('sort=' + sort);
  if (selected || minPriceIrr || maxPriceIrr || inStockOnly || sort) seo.indexable = false;
  if (page > 1) {
    queryParts.push('page=' + page);
    seo.title += ' — ' + page;
  }
  if (queryParts.length) seo.canonicalPath += '?' + queryParts.join('&');
  return {
    items,
    pageInfo: { page, pageSize, total, pageCount: Math.ceil(total / pageSize) },
    evaluatedAt: await now(tx),
    rankingVersion,
    category: { id, name: category.name },
    breadcrumb: await breadcrumb(tx, id),
    facets: [],
    brandFacet: await brandFacet(tx, brandCounts, selected),
    priceFacet: { minIrr: filters.minPriceIrr, maxIrr: filters.maxPriceIrr },
    availabilityFacet: { inStockCount: filters.inStockCount },
    seo,
  };
}

export async function brandPage(
  tx: TransactionContext,
  id: string,
  config: SecurityConfig,
  page = 1,
  pageSize = 24,
  sort?: 'priceAsc' | 'priceDesc' | 'newest' | 'bestSelling',
  minPriceIrr?: string,
  maxPriceIrr?: string,
  inStockOnly = false,
): Promise<Schemas['BrandPage']> {
  const brand = await getBrand(tx, id);
  if (brand.status !== 'active') throw new DomainError('ResourceNotFound');
  const route = await ownerRoute(tx, 'brand', id);
  if (!route) throw new DomainError('ResourceNotFound');
  const { total, ids, filters } = await catalog.brandProductIds(
    tx,
    id,
    page,
    pageSize,
    sort,
    minPriceIrr,
    maxPriceIrr,
    inStockOnly,
  );
  const items = productCards(ids, await facts(tx, ids, config));
  const seo = await seoView(tx, route, brand.name, brand.description, true);
  const queryParts: string[] = [];
  if (minPriceIrr && BigInt(minPriceIrr) % 10n === 0n)
    queryParts.push('minPriceToman=' + BigInt(minPriceIrr) / 10n);
  if (maxPriceIrr && BigInt(maxPriceIrr) % 10n === 0n)
    queryParts.push('maxPriceToman=' + BigInt(maxPriceIrr) / 10n);
  if (inStockOnly) queryParts.push('availability=inStock');
  if (sort) queryParts.push('sort=' + sort);
  if (minPriceIrr || maxPriceIrr || inStockOnly || sort) seo.indexable = false;
  if (page > 1) {
    queryParts.push('page=' + page);
    seo.title += ' — ' + page;
  }
  if (queryParts.length) seo.canonicalPath += '?' + queryParts.join('&');
  return {
    items,
    pageInfo: { page, pageSize, total, pageCount: Math.ceil(total / pageSize) },
    evaluatedAt: await now(tx),
    brand: { id, name: brand.name },
    facets: [],
    priceFacet: { minIrr: filters.minPriceIrr, maxIrr: filters.maxPriceIrr },
    availabilityFacet: { inStockCount: filters.inStockCount },
    seo,
  };
}

export async function searchPage(
  tx: TransactionContext,
  query: string,
  config: SecurityConfig,
  page = 1,
  pageSize = 24,
  sort?: 'priceAsc' | 'priceDesc' | 'newest' | 'bestSelling',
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
    priceFacet: { minIrr: result.filters.minPriceIrr, maxIrr: result.filters.maxPriceIrr },
    availabilityFacet: { inStockCount: result.filters.inStockCount },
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

/** Complete public taxonomy; unlike home merchandising or search facets this is independent of products. */
export async function categoryDirectory(
  tx: TransactionContext,
  config: SecurityConfig,
): Promise<Schemas['CategoryDirectoryView']> {
  const categories = await activeCategories(tx); // bounded to 500; deterministic position/id order
  const routes = await ownerRoutes(
    tx,
    'category',
    categories.map((category) => category.id),
  );
  const visible = categories.filter((category) => routes.has(category.id));
  const images = await mediaViews(
    tx,
    visible.flatMap((category) => (category.mediaAssetId ? [category.mediaAssetId] : [])),
    config.mediaOrigin,
  );
  return {
    items: visible.map((category) => ({
      id: category.id,
      name: category.name,
      parentId: category.parentId,
      path: routes.get(category.id)!.normalized_path,
      media: category.mediaAssetId ? (images.get(category.mediaAssetId) ?? null) : null,
    })),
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
    return r ? [{ id: c.id, name: c.name, parentId: c.parentId, path: r.normalized_path }] : [];
  });
  const visibleBrands = brands.flatMap((b) => {
    const r = brandRoutes.get(b.id);
    return r ? [{ id: b.id, name: b.name, path: r.normalized_path }] : [];
  });
  return {
    categories: visibleCategories.slice(0, 250),
    brands: visibleBrands.slice(0, 250),
    truncated: visibleCategories.length > 250 || visibleBrands.length > 250,
    links: [],
    evaluatedAt: await now(tx),
  };
}
