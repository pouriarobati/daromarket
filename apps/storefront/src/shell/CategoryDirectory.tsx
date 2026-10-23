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

export function CategoryDirectory({ categories }: { categories: DirectoryCategory[] }) {
  return (
    <div className="category-directory">
      <header className="category-directory__heading">
        <h1>دسته‌بندی محصولات</h1>
        <p>محصولات مورد نیازتان را از میان دسته‌بندی‌ها پیدا کنید.</p>
      </header>
      {categories.length > 0 ? (
        <nav aria-label="دسته‌بندی‌های دارومارکت">
          <ul className="category-directory__list" role="list">
            {groupedDirectory(categories).map(({ root, children }) => (
              <li className="category-directory__group" key={root.id}>
                {children.length === 0 && (
                  <a className="category-directory__group-link" href={root.path}>
                    <strong>{root.name}</strong>
                    <ProductCount count={root.count} />
                  </a>
                )}
                {children.length > 0 && (
                  <details className="category-directory__disclosure">
                    <summary>{root.name}</summary>
                    <a href={root.path}>همه محصولات این دسته</a>
                    <ul className="category-directory__children" role="list">
                      {children.map(({ category, depth }) => (
                        <li
                          key={category.id}
                          data-depth={depth}
                          className="category-directory__child"
                        >
                          <a href={category.path}>
                            <span>{category.name}</span>
                            <ProductCount count={category.count} />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </nav>
      ) : (
        <div className="category-directory__empty">
          <p>فعلاً دسته‌بندی قابل نمایش وجود ندارد.</p>
          <a href="/search">مشاهده همه محصولات</a>
        </div>
      )}
      <a className="category-directory__all" href="/search">
        جستجو در همه محصولات
      </a>
    </div>
  );
}
