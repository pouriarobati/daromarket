import type { components } from '@daromarket/api-client';
import { ProgressiveArticleGrid } from './ProgressiveArticleGrid.tsx';

type ArticlePage = components['schemas']['PublicArticlePage'];

export function BlogListing({
  page,
  heading = 'خواندنی‌های دارومارکت',
  basePath = '/blog',
  category,
  tag,
}: {
  page: ArticlePage;
  heading?: string;
  basePath?: string;
  category?: string;
  tag?: string;
}) {
  return (
    <div className="readings-page">
      <header className="readings-page__header">
        <p className="readings-page__eyebrow">مجله سلامت و سبک زندگی</p>
        <h1>{heading}</h1>
        <p>محتوای کاربردی درباره سلامت، مکمل‌ها، مراقبت شخصی و انتخاب آگاهانه محصولات.</p>
      </header>

      <section aria-labelledby="latest-readings">
        <div className="readings-section-heading">
          <h2 id="latest-readings">{page.pageInfo.page === 1 ? 'جدیدترین مطالب' : 'مطالب'}</h2>
          <span>{page.pageInfo.total.toLocaleString('fa-IR')} مطلب</span>
        </div>
        <ProgressiveArticleGrid
          key={basePath + '?page=' + page.pageInfo.page}
          page={page}
          basePath={basePath}
          {...(category ? { category } : {})}
          {...(tag ? { tag } : {})}
        />
      </section>
    </div>
  );
}
