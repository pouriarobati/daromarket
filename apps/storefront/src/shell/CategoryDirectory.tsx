import type { components } from '@daromarket/api-client';

type Category = components['schemas']['CategoryFacet']['values'][number];

export function CategoryDirectory({ categories }: { categories: Category[] }) {
  return (
    <div className="category-directory">
      <header className="category-directory__heading">
        <h1>دسته‌بندی محصولات</h1>
        <p>محصولات مورد نیازتان را از میان دسته‌بندی‌ها پیدا کنید.</p>
      </header>
      {categories.length > 0 ? (
        <nav aria-label="دسته‌بندی‌های دارومارکت">
          <ul className="category-directory__list" role="list">
            {categories.map((category) => (
              <li key={category.categoryId}>
                <a href={`/search?categoryId=${encodeURIComponent(category.categoryId)}`}>
                  <span>{category.name}</span>
                  <small>{new Intl.NumberFormat('fa-IR').format(category.count)} محصول</small>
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
