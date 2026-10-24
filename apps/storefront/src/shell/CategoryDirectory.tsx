'use client';

import { useState, useId } from 'react';
import { ChevronDown, ChevronLeft, LayoutGrid } from 'lucide-react';
import type { DirectoryCategory } from './category-directory-data.ts';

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

function CategoryChildren({
  categories,
  parentId,
  ancestors = [],
}: {
  categories: DirectoryCategory[];
  parentId: string;
  ancestors?: string[];
}) {
  const children = categories.filter(
    (category) => category.parentId === parentId && !ancestors.includes(category.id),
  );
  return (
    <ul className="category-browser__children" role="list">
      {children.map((category) => {
        const nested = categories.some(
          (entry) => entry.parentId === category.id && ![...ancestors, parentId].includes(entry.id),
        );
        return (
          <li key={category.id}>
            {nested ? (
              <details>
                <summary>
                  {category.name}
                  <ChevronDown aria-hidden="true" />
                </summary>
                <a href={category.path}>همه محصولات {category.name}</a>
                <CategoryChildren
                  categories={categories}
                  parentId={category.id}
                  ancestors={[...ancestors, parentId]}
                />
              </details>
            ) : (
              <a href={category.path}>
                <span>{category.name}</span>
                <ProductCount count={category.count} />
                <ChevronLeft aria-hidden="true" />
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function CategoryDirectory({ categories }: { categories: DirectoryCategory[] }) {
  const groups = groupedDirectory(categories);
  const [selectedId, setSelectedId] = useState(groups[0]?.root.id ?? '');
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
                <LayoutGrid aria-hidden="true" />
                <span>{root.name}</span>
              </button>
            ))}
          </nav>
          <section
            id={panelId}
            className="category-browser__panel"
            aria-label={selected.root.name}
            key={selected.root.id}
          >
            <a className="category-browser__all" href={selected.root.path}>
              همه محصولات {selected.root.name}
              <ChevronLeft aria-hidden="true" />
            </a>
            <h2>{selected.root.name}</h2>
            {selected.children.length ? (
              <CategoryChildren
                categories={selected.children.map(({ category }) => category)}
                parentId={selected.root.id}
              />
            ) : (
              <p className="category-browser__hint">
                برای دیدن محصولات این دسته، «همه محصولات» را انتخاب کنید.
              </p>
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
