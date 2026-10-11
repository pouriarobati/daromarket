type SectionType =
  | 'mega_banner'
  | 'banner'
  | 'banner_list'
  | 'product_collection'
  | 'landing_row'
  | 'category_row'
  | 'brand_row'
  | 'readings';

// UX mirror only. The API publish validator is the authoritative policy.
export const HOMEPAGE_COMPOSITION_POLICY = {
  maxEnabledSections: 16,
  maxProductCards: 48,
  maxMediaItems: 48,
  maxNavigationItems: 96,
  sections: {
    mega_banner: { defaultItems: 4, maxItems: 6 },
    banner: { defaultItems: 1, maxItems: 1 },
    banner_list: { defaultItems: 6, maxItems: 12 },
    product_collection: { defaultItems: 8, maxItems: 12 },
    landing_row: { defaultItems: 6, maxItems: 12 },
    category_row: { defaultItems: 12, maxItems: 24 },
    brand_row: { defaultItems: 12, maxItems: 24 },
    readings: { defaultItems: 4, maxItems: 12 },
  },
} as const;

type Section = {
  sectionType: SectionType;
  maxItems: number | null | undefined;
  selectedItemCount?: number;
};
export function homepageCompositionUsage(sections: readonly Section[]) {
  const usage = {
    enabledSections: sections.length,
    productCards: 0,
    mediaItems: 0,
    navigationItems: 0,
  };
  for (const section of sections) {
    const rule = HOMEPAGE_COMPOSITION_POLICY.sections[section.sectionType];
    const limit = Math.min(section.maxItems ?? rule.defaultItems, rule.maxItems);
    const selected = section.selectedItemCount ?? 0;
    if (section.sectionType === 'product_collection') {
      usage.productCards += limit;
      usage.mediaItems += 1;
    } else if (section.sectionType === 'mega_banner' || section.sectionType === 'banner') {
      usage.mediaItems += Math.min(selected || 1, limit);
    } else if (section.sectionType === 'banner_list' || section.sectionType === 'landing_row') {
      usage.mediaItems += limit;
    } else if (section.sectionType === 'brand_row' || section.sectionType === 'category_row') {
      usage.navigationItems += selected > 0 ? Math.min(selected, limit) : limit;
    } else if (section.sectionType === 'readings') {
      usage.mediaItems += limit;
    }
  }
  return usage;
}

export function homepageCompositionExcess(usage: ReturnType<typeof homepageCompositionUsage>) {
  const p = HOMEPAGE_COMPOSITION_POLICY;
  if (usage.enabledSections > p.maxEnabledSections)
    return {
      budget: 'enabledSections' as const,
      requested: usage.enabledSections,
      maximum: p.maxEnabledSections,
    };
  if (usage.productCards > p.maxProductCards)
    return {
      budget: 'productCards' as const,
      requested: usage.productCards,
      maximum: p.maxProductCards,
    };
  if (usage.mediaItems > p.maxMediaItems)
    return { budget: 'mediaItems' as const, requested: usage.mediaItems, maximum: p.maxMediaItems };
  if (usage.navigationItems > p.maxNavigationItems)
    return {
      budget: 'navigationItems' as const,
      requested: usage.navigationItems,
      maximum: p.maxNavigationItems,
    };
  return null;
}

/** Advisory only: the API remains authoritative for publication and resource readiness. */
export function homepagePublicationWarnings(
  sections: readonly {
    enabled: boolean;
    sectionType: SectionType;
    productCollectionId?: string | null;
    bannerListId?: string | null;
    bannerIds?: readonly string[];
    landingIds?: readonly string[];
    brandIds?: readonly string[];
    categoryIds?: readonly string[];
    readingsSource?: string | null;
    readingArticleIds?: readonly string[] | null;
  }[],
): string[] {
  const enabled = sections
    .map((section, index) => ({ section, index }))
    .filter(({ section }) => section.enabled);
  if (!enabled.length) return ['هیچ سکشن فعالی برای نمایش در صفحه اصلی انتخاب نشده است.'];

  const warnings: string[] = [];
  for (const { section, index } of enabled) {
    const prefix = 'سکشن ' + new Intl.NumberFormat('fa-IR').format(index + 1) + ': ';
    if (section.sectionType === 'product_collection' && !section.productCollectionId)
      warnings.push(prefix + 'پروداکت کالکشن انتخاب نشده است.');
    if (
      (section.sectionType === 'mega_banner' || section.sectionType === 'banner') &&
      !section.bannerIds?.length
    )
      warnings.push(prefix + 'بنری انتخاب نشده است.');
    if (section.sectionType === 'banner_list' && !section.bannerListId)
      warnings.push(prefix + 'بنر لیست انتخاب نشده است.');
    if (section.sectionType === 'landing_row' && !section.landingIds?.length)
      warnings.push(prefix + 'لندینگ انتخاب نشده است.');
    if (section.sectionType === 'brand_row' && !section.brandIds?.length)
      warnings.push(prefix + 'برندی انتخاب نشده است.');
    if (section.sectionType === 'category_row' && !section.categoryIds?.length)
      warnings.push(prefix + 'کتگوری انتخاب نشده است.');
    if (
      section.sectionType === 'readings' &&
      section.readingsSource === 'manual' &&
      !section.readingArticleIds?.length
    )
      warnings.push(prefix + 'هیچ مقاله‌ای برای منبع دستی انتخاب نشده است.');
  }
  return warnings;
}
