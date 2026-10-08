import type { components } from '@daromarket/api-client';
import { ResponsiveMedia } from '../ui/ResponsiveMedia.tsx';

type Article = components['schemas']['PublicArticleCard'];

function faDate(value: string) {
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(new Date(value));
}

export function ArticleCard({
  article,
  priority = false,
}: {
  article: Article;
  priority?: boolean;
}) {
  return (
    <article className="reading-card">
      <a className="reading-card__link" href={article.path}>
        <div className="reading-card__media">
          {article.featuredImage ? (
            <ResponsiveMedia
              media={article.featuredImage}
              sizes="(min-width: 80rem) 19rem, (min-width: 48rem) 31vw, 84vw"
              primary={priority}
              imageClassName="reading-card__image"
            />
          ) : (
            <div className="reading-card__placeholder" aria-hidden="true">
              D
            </div>
          )}
        </div>
        <div className="reading-card__body">
          <div className="reading-card__meta">
            {article.categories[0] && <span>{article.categories[0].name}</span>}
            <time dateTime={article.publishedAt}>{faDate(article.publishedAt)}</time>
          </div>
          <h3>{article.title}</h3>
          <p>{article.excerpt}</p>
          <span className="reading-card__cta">ادامه مطلب ←</span>
        </div>
      </a>
    </article>
  );
}
