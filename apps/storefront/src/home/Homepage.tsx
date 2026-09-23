import type { components } from '@daromarket/api-client';

type NavigationView = components['schemas']['NavigationView'];

export function Homepage({ navigation }: { navigation: NavigationView }) {
  return (
    <div className="home">
      <header className="home__intro">
        <h1>دارومارکت</h1>
      </header>

      {navigation.categories.length ? (
        <section className="home__categories" aria-labelledby="home-categories-heading">
          <h2 id="home-categories-heading">دسته‌بندی محصولات</h2>
          <nav id="categories" tabIndex={-1} aria-label="دسته‌بندی محصولات">
            <ul className="home__category-grid ui-grid" role="list">
              {navigation.categories.map((category) => (
                <li key={category.id}>
                  <a className="home__category-link" href={category.path}>
                    {category.name}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </section>
      ) : (
        <section
          id="categories"
          tabIndex={-1}
          className="home__empty"
          aria-labelledby="home-empty-heading"
        >
          <h2 id="home-empty-heading">دسته‌بندی برای نمایش نیست</h2>
          <p>دسته‌بندی منتشرشده‌ای وجود ندارد.</p>
        </section>
      )}

      {navigation.brands.length > 0 && (
        <section className="home__brands" aria-labelledby="home-brands-heading">
          <h2 id="home-brands-heading">برندها</h2>
          <nav aria-label="برندها">
            <ul className="home__brand-grid ui-grid" role="list">
              {navigation.brands.map((brand) => (
                <li key={brand.id}>
                  <a className="home__brand-link" href={brand.path}>
                    {brand.name}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </section>
      )}
    </div>
  );
}
