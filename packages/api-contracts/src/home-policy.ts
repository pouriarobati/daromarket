export const HOMEPAGE_COMPOSITION_POLICY = {
  maxEnabledSections: 16,
  maxProductCards: 48,
  maxMediaItems: 64, // Supports media-rich Landing rows without exposing layout quotas in the Home composer.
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

export type HomepageSectionType = keyof typeof HOMEPAGE_COMPOSITION_POLICY.sections;

export function homepageSectionRequestedLimit(
  sectionType: HomepageSectionType,
  requested: number | null | undefined,
): number {
  return requested ?? HOMEPAGE_COMPOSITION_POLICY.sections[sectionType].defaultItems;
}

export function homepageSectionEffectiveLimit(
  sectionType: HomepageSectionType,
  requested: number | null | undefined,
): number {
  const rule = HOMEPAGE_COMPOSITION_POLICY.sections[sectionType];
  return Math.min(homepageSectionRequestedLimit(sectionType, requested), rule.maxItems);
}

export interface HomepageCompositionSection {
  sectionType: HomepageSectionType;
  maxItems: number | null | undefined;
  selectedItemCount?: number;
}

export interface HomepageCompositionUsage {
  enabledSections: number;
  productCards: number;
  mediaItems: number;
  navigationItems: number;
}

export function homepageCompositionUsage(
  sections: readonly HomepageCompositionSection[],
): HomepageCompositionUsage {
  const usage: HomepageCompositionUsage = {
    enabledSections: sections.length,
    productCards: 0,
    mediaItems: 0,
    navigationItems: 0,
  };
  for (const section of sections) {
    const limit = homepageSectionEffectiveLimit(section.sectionType, section.maxItems);
    const selected = section.selectedItemCount ?? 0;
    switch (section.sectionType) {
      case 'product_collection':
        usage.productCards += limit;
        usage.mediaItems += 1;
        break;
      case 'mega_banner':
      case 'banner':
        usage.mediaItems += Math.min(selected || 1, limit);
        break;
      case 'banner_list':
        usage.mediaItems += limit;
        break;
      case 'landing_row':
        // Landing content owns item counts; Home only places the Landing resource.
        usage.mediaItems +=
          section.selectedItemCount === undefined
            ? limit
            : Math.min(selected, HOMEPAGE_COMPOSITION_POLICY.sections.landing_row.maxItems);
        break;
      case 'brand_row':
      case 'category_row':
        usage.navigationItems += selected > 0 ? Math.min(selected, limit) : limit;
        break;
      case 'readings':
        usage.mediaItems += limit;
        break;
    }
  }
  return usage;
}

export interface HomepageCompositionExcess {
  budget: keyof HomepageCompositionUsage;
  requested: number;
  maximum: number;
}

export function homepageCompositionExcess(
  usage: HomepageCompositionUsage,
): HomepageCompositionExcess | null {
  const policy = HOMEPAGE_COMPOSITION_POLICY;
  if (usage.enabledSections > policy.maxEnabledSections)
    return {
      budget: 'enabledSections',
      requested: usage.enabledSections,
      maximum: policy.maxEnabledSections,
    };
  if (usage.productCards > policy.maxProductCards)
    return {
      budget: 'productCards',
      requested: usage.productCards,
      maximum: policy.maxProductCards,
    };
  if (usage.mediaItems > policy.maxMediaItems)
    return { budget: 'mediaItems', requested: usage.mediaItems, maximum: policy.maxMediaItems };
  if (usage.navigationItems > policy.maxNavigationItems)
    return {
      budget: 'navigationItems',
      requested: usage.navigationItems,
      maximum: policy.maxNavigationItems,
    };
  return null;
}
