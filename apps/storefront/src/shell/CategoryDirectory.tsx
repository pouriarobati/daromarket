'use client';

import { useState, useId } from 'react';
import { ChevronDown, ChevronLeft, LayoutGrid } from 'lucide-react';
import type { DirectoryCategory } from './category-directory-data.ts';
import { ResponsiveMedia } from '../ui/ResponsiveMedia.tsx';
import { responsiveImageManifest } from '../ui/responsive-media.ts';

/** Keep every published category reachable, including orphaned legacy nodes. */
export function orderedDirectory(
  categories: readonly DirectoryCategory[],
): Array<{ category: DirectoryCategory; depth: number }> {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const children = new Map<string, DirectoryCategory[]>();
  for (const category of categories) {
    if (!category.parentId || category.parentId === category.id) continue;
    const current = children.get(category.parentId) ?? [];
    current.push(category);
    children.set(category.parentId, current);
  }
  const visited = new Set<string>();
  const ordered: Array<{ category: DirectoryCategory; depth: number }> = [];
  const walk = (category: DirectoryCategory, depth: number) => {
    if (visited.has(category.id)) return;
    visited.add(category.id);
    ordered.push({ category, depth: Math.min(depth, 3) });
    for (const child of children.get(category.id) ?? []) walk(child, depth + 1);
  };
  categories
    .filter((category) => !category.parentId || !byId.has(category.parentId))
    .forEach((category) => walk(category, 0));
  // Keep cyclic and malformed legacy taxonomy visible as standalone roots.
  for (const category of categories) walk(category, 0);
  return ordered;
}

export function groupedDirectory(categories: readonly DirectoryCategory[]) {
  const groups: Array<{
    root: DirectoryCategory;
    children: Array<{ category: DirectoryCategory; depth: number }>;
  }> = [];
  for (const entry of orderedDirectory(categories)) {
    if (entry.depth === 0 || groups.length === 0) {
      groups.push({ root: entry.category, children: [] });
    } else {
      groups[groups.length - 1]!.children.push(entry);
    }
  }
  return groups;
}

function ProductCount({ count }: { count: number | null }) {
  if (count === null) return null;
  return <small>{new Intl.NumberFormat('fa-IR').format(count)} محصول</small>;
}

function CategoryArtwork({
  category,
  rail = false,
}: {
  category: DirectoryCategory;
  rail?: boolean;
}) {
  const hasImage = category.media && responsiveImageManifest(category.media);
  return (
    <span className={rail ? 'category-browser__root-art' : 'category-browser__art'}>
      {hasImage ? (
        <ResponsiveMedia
          media={category.media!}
          sizes={rail ? '64px' : '(max-width: 640px) 76px, 96px'}
          alt=""
          pictureClassName="category-browser__media"
          imageClassName="category-browser__img"
        />
      ) : (
        <LayoutGrid aria-hidden="true" />
      )}
    </span>
  );
}

function CategoryTile({ category, all = false }: { category: DirectoryCategory; all?: boolean }) {
  return (
    <a className="category-browser__tile" href={category.path}>
      {all ? (
        <span className="category-browser__art category-browser__art--all">
          <LayoutGrid aria-hidden="true" />
        </span>
      ) : (
        <CategoryArtwork category={category} />
      )}
      <span className="category-browser__tile-label">
        {all ? `همه ${category.name}` : category.name}
      </span>
      {!all && <ProductCount count={category.count} />}
    </a>
  );
}

function CategoryChildren({
  categories,
  parentId,
  ancestors = [],
  level = 0,
  allCategory,
}: {
  categories: DirectoryCategory[];
  parentId: string;
  ancestors?: string[];
  level?: number;
  allCategory?: DirectoryCategory;
}) {
  const lineage = [...ancestors, parentId];
  const children = categories.filter(
    (category) => category.parentId === parentId && !lineage.includes(category.id),
  );
  const hasChildren = (category: DirectoryCategory) =>
    categories.some(
      (entry) =>
        entry.parentId === category.id && entry.id !== category.id && !lineage.includes(entry.id),
    );
  const firstSectionId = children.find(hasChildren)?.id;
  return (
    <div className="category-browser__children">
      {children.map((category) =>
        hasChildren(category) ? (
          <details
            className="category-browser__section"
            key={category.id}
            open={level === 0 && category.id === firstSectionId}
          >
            <summary>
              <span>{category.name}</span>
              <ChevronDown aria-hidden="true" />
            </summary>
            <CategoryChildren
              categories={categories}
              parentId={category.id}
              ancestors={lineage}
              level={level + 1}
              allCategory={category}
            />
          </details>
        ) : (
          <CategoryTile key={category.id} category={category} />
        ),
      )}
      {allCategory && <CategoryTile category={allCategory} all />}
    </div>
  );
}

export function CategoryDirectory({ categories }: { categories: DirectoryCategory[] }) {
  const groups = groupedDirectory(categories);
  const [selectedId, setSelectedId] = useState(
    groups.find((group) => group.children.length > 0)?.root.id ?? groups[0]?.root.id ?? '',
  );
  const selected = groups.find((group) => group.root.id === selectedId) ?? groups[0];
  const panelId = useId();
  return (
    <div className="category-directory">
      <header className="category-directory__heading">
        <h1>دسته‌بندی محصولات</h1>
      </header>
      {selected ? (
        <div className="category-browser">
          <nav className="category-browser__roots" aria-label="دسته‌بندی‌های اصلی">
            {groups.map(({ root }) => (
              <button
                key={root.id}
                type="button"
                aria-pressed={selected.root.id === root.id}
                aria-controls={panelId}
                onClick={() => setSelectedId(root.id)}
              >
                <CategoryArtwork category={root} rail />
                <span>{root.name}</span>
              </button>
            ))}
          </nav>
          <section
            id={panelId}
            className={
              selected.children.length
                ? 'category-browser__panel'
                : 'category-browser__panel category-browser__panel--leaf'
            }
            aria-label={selected.root.name}
            key={selected.root.id}
          >
            {selected.children.length ? (
              <>
                <a className="category-browser__all" href={selected.root.path}>
                  همه محصولات {selected.root.name}
                  <ChevronLeft aria-hidden="true" />
                </a>
                <h2>{selected.root.name}</h2>
                <CategoryChildren
                  categories={selected.children.map(({ category }) => category)}
                  parentId={selected.root.id}
                />
              </>
            ) : (
              <a className="category-browser__leaf-card" href={selected.root.path}>
                <CategoryArtwork category={selected.root} />
                <h2>محصولات {selected.root.name}</h2>
                <span>
                  مشاهده همه محصولات
                  <ChevronLeft aria-hidden="true" />
                </span>
              </a>
            )}
          </section>
        </div>
      ) : (
        <p className="category-directory__empty">فعلاً دسته‌بندی قابل نمایش وجود ندارد.</p>
      )}
      <noscript>
        <nav aria-label="همه دسته‌بندی‌ها">
          {orderedDirectory(categories).map(({ category }) => (
            <p key={category.id}>
              <a href={category.path}>{category.name}</a>
            </p>
          ))}
        </nav>
      </noscript>
      <a className="category-directory__all" href="/search">
        جستجو در همه محصولات
      </a>
    </div>
  );
}
