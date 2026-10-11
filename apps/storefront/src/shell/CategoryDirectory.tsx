import type { DirectoryCategory } from './category-directory-data.ts';

/** Keep every active category reachable, even if its parent lacks a published route. */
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
  // Defensive against malformed legacy parent cycles.
  for (const category of categories) walk(category, 0);
  return ordered;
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
            {orderedDirectory(categories).map(({ category, depth }) => (
              <li
                key={category.id}
                data-depth={depth}
                className={depth ? 'category-directory__child' : undefined}
              >
                <a href={category.path}>
                  <span>{category.name}</span>
                  {category.count !== null && (
                    <small>{new Intl.NumberFormat('fa-IR').format(category.count)} محصول</small>
                  )}
                </a>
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
