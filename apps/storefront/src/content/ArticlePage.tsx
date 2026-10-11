import type { components } from '@daromarket/api-client';
import { ResponsiveMedia } from '../ui/ResponsiveMedia.tsx';

type Detail = components['schemas']['PublicArticleDetail'];
type Block = components['schemas']['ArticleBlock'];

function faDate(value: string) {
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'long' }).format(new Date(value));
}

function anchor(text: string, index: number) {
  const normalized = text
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}-]+/gu, '');
  return normalized || 'section-' + index;
}

function BlockView({ block, index }: { block: Block; index: number }) {
  if (block.type === 'heading2') return <h2 id={anchor(block.text, index)}>{block.text}</h2>;
  if (block.type === 'heading3') return <h3 id={anchor(block.text, index)}>{block.text}</h3>;
  if (block.type === 'bulleted_list')
    return (
      <ul>
        {block.items.map((item, itemIndex) => (
          <li key={itemIndex}>{item}</li>
        ))}
      </ul>
    );
  if (block.type === 'quote') return <blockquote>{block.text}</blockquote>;
  if (block.type === 'callout') return <aside className="article-callout">{block.text}</aside>;
  return <p>{block.text}</p>;
}

export function ArticlePage({ detail }: { detail: Detail }) {
  const toc = detail.blocks
    .map((block, index) => ({ block, index }))
    .filter(({ block }) => block.type === 'heading2' || block.type === 'heading3');

  return (
    <main className="article-page">
      <nav className="article-breadcrumb" aria-label="مسیر">
        <a href="/">دارومارکت</a>
        <span>/</span>
        <a href="/blog">خواندنی‌ها</a>
        {detail.article.categories[0] && (
          <>
            <span>/</span>
            <span>{detail.article.categories[0].name}</span>
          </>
        )}
      </nav>

      <article>
        <header className="article-hero">
          {detail.article.categories[0] && (
            <p className="article-hero__category">{detail.article.categories[0].name}</p>
          )}
          <h1>{detail.article.title}</h1>
          <p className="article-hero__excerpt">{detail.article.excerpt}</p>
          <div className="article-byline">
            {detail.author && (
              <span>
                نویسنده: {detail.author.name}
                {detail.author.credentials ? '، ' + detail.author.credentials : ''}
              </span>
            )}
            <time dateTime={detail.article.publishedAt}>
              انتشار: {faDate(detail.article.publishedAt)}
            </time>
            {detail.lastReviewedAt && (
              <time dateTime={detail.lastReviewedAt}>بازبینی: {faDate(detail.lastReviewedAt)}</time>
            )}
          </div>
          {detail.reviewer && (
            <p className="article-reviewer">
              بازبینی علمی: {detail.reviewer.name}
              {detail.reviewer.credentials ? '، ' + detail.reviewer.credentials : ''}
            </p>
          )}
          {detail.article.featuredImage && (
            <ResponsiveMedia
              media={detail.article.featuredImage}
              sizes="(min-width: 80rem) 70rem, calc(100vw - 2rem)"
              primary
              pictureClassName="article-hero__picture"
              imageClassName="article-hero__image"
              preferLargestSource
            />
          )}
        </header>

        <div className="article-layout">
          {toc.length > 1 && (
            <aside className="article-toc">
              <strong>در این مطلب</strong>
              <ol>
                {toc.map(({ block, index }) => (
                  <li className={block.type === 'heading3' ? 'is-sub' : ''} key={index}>
                    <a href={'#' + anchor(block.text, index)}>{block.text}</a>
                  </li>
                ))}
              </ol>
            </aside>
          )}

          <div className="article-content">
            {detail.legacyHtml ? (
              <div
                className="article-legacy-html"
                // The migration stores only allowlist-sanitized WordPress HTML here.
                dangerouslySetInnerHTML={{ __html: detail.legacyHtml }}
              />
            ) : (
              detail.blocks.map((block, index) => (
                <BlockView key={index} block={block} index={index} />
              ))
            )}
            {detail.tags.length > 0 && (
              <footer className="article-tags">
                {detail.tags.map((tag) => (
                  <span key={tag.id}>#{tag.name}</span>
                ))}
              </footer>
            )}
            <aside className="article-disclaimer">
              محتوای این صفحه جنبه آموزشی دارد و جایگزین تشخیص یا توصیه پزشک و داروساز نیست.
            </aside>
          </div>
        </div>
      </article>
    </main>
  );
}
