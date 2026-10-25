import type { components } from '@daromarket/api-client';

type S = components['schemas'];

export type DirectoryCategory = {
  id: string;
  name: string;
  parentId: string | null;
  path: string;
  count: number | null;
  media?: S['MediaView'] | null;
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
          parentId: category.parentId,
          path: category.path,
          count: null,
          media: category.media ?? null,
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
        parentId: null,
        path: '/search?categoryId=' + encodeURIComponent(item.categoryId),
        count: item.count,
        media: null,
      });
  }
  return [...discovered.values()];
}

/** Authoritative category hierarchy is already ordered in the Catalog domain. */
export function publicDirectoryCategories(view: S['CategoryDirectoryView']): DirectoryCategory[] {
  return view.items.map((item) => ({
    id: item.id,
    name: item.name,
    parentId: item.parentId,
    path: item.path,
    count: null,
    media: item.media ?? null,
  }));
}
