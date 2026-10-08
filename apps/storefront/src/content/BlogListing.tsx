import type { components } from '@daromarket/api-client';
import { ArticleCard } from './ArticleCard.tsx';

type ArticlePage = components['schemas']['PublicArticlePage'];

export function BlogListing({
  page,
  heading = 'خواندنی‌های دارومارکت',
  basePath = '/blog',
}: {
  page: ArticlePage;
  heading?: string;
  basePath?: string;
}) {
  const featured = page.items.find((item) => item.featured) ?? page.items[0];
  const remaining = featured ? page.items.filter((item) => item.id !== featured.id) : [];
  const previous = page.pageInfo.page > 1 ? page.pageInfo.page - 1 : null;
  const next = page.pageInfo.page < page.pageInfo.pageCount ? page.pageInfo.page + 1 : null;
  const pageHref = (value: number) => (value === 1 ? basePath : basePath + '?page=' + value);

  return (
    <main className="readings-page">
      <header className="readings-page__header">
        <p className="readings-page__eyebrow">مجله سلامت و سبک زندگی</p>
        <h1>{heading}</h1>
        <p>محتوای کاربردی درباره سلامت، مکمل‌ها، مراقبت شخصی و انتخاب آگاهانه محصولات.</p>
      </header>

      {featured && page.pageInfo.page === 1 && (
        <section className="readings-featured" aria-label="مطلب ویژه">
          <ArticleCard article={featured} priority />
        </section>
      )}

      <section aria-labelledby="latest-readings">
        <div className="readings-section-heading">
          <h2 id="latest-readings">{page.pageInfo.page === 1 ? 'جدیدترین مطالب' : 'مطالب'}</h2>
          <span>{page.pageInfo.total.toLocaleString('fa-IR')} مطلب</span>
        </div>
        <div className="readings-grid">
          {(page.pageInfo.page === 1 ? remaining : page.items).map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      </section>

      {page.pageInfo.pageCount > 1 && (
        <nav className="readings-pagination" aria-label="صفحه‌بندی خواندنی‌ها">
          {previous ? <a href={pageHref(previous)}>صفحه قبل</a> : <span aria-hidden="true" />}
          <span>
            صفحه {page.pageInfo.page.toLocaleString('fa-IR')} از{' '}
            {page.pageInfo.pageCount.toLocaleString('fa-IR')}
          </span>
          {next ? <a href={pageHref(next)}>صفحه بعد</a> : <span aria-hidden="true" />}
        </nav>
      )}
    </main>
  );
}
