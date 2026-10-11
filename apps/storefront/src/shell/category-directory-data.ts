import type { components } from '@daromarket/api-client';

type S = components['schemas'];

export type DirectoryCategory = {
  id: string;
  name: string;
  path: string;
  count: number | null;
};

/** Category facets reflect results, not all navigation; supplement them with published home taxonomy. */
export function directoryCategories(
  facet: S['CategoryFacet'] | null,
  home: S['HomePageView'] | null,
): DirectoryCategory[] {
  const discovered = new Map<string, DirectoryCategory>();
  for (const section of home?.sections ?? []) {
    if (section.sectionType !== 'category_row') continue;
    for (const category of section.categories) {
      if (!discovered.has(category.id))
        discovered.set(category.id, {
          id: category.id,
          name: category.name,
          path: category.path,
          count: null,
        });
    }
  }
  for (const item of facet?.values ?? []) {
    const existing = discovered.get(item.categoryId);
    if (existing) discovered.set(item.categoryId, { ...existing, count: item.count });
    else
      discovered.set(item.categoryId, {
        id: item.categoryId,
        name: item.name,
        path: '/search?categoryId=' + encodeURIComponent(item.categoryId),
        count: item.count,
      });
  }
  return [...discovered.values()];
}
