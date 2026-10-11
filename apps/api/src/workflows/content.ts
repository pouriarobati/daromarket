import type { SecurityConfig } from '../config/security.js';
import type { Schemas } from '../foundation/records.js';
import type { TransactionContext } from '../foundation/transaction.js';
import { requiredRow } from '../foundation/domain-error.js';
import { mediaViews } from '../modules/media/application.js';
import * as content from '../modules/content/application.js';

async function cardViews(
  tx: TransactionContext,
  rows: readonly content.ArticleRow[],
  config: SecurityConfig,
): Promise<Schemas['PublicArticleCard'][]> {
  const ids = rows.map((row) => row.id);
  const categories = await content.articleCategoryRows(tx, ids);
  const media = await mediaViews(
    tx,
    [
      ...new Set(
        rows.flatMap((row) => (row.featured_media_asset_id ? [row.featured_media_asset_id] : [])),
      ),
    ],
    config.mediaOrigin,
  );
  return rows.map((row) => {
    const publishedAt = row.published_at ?? row.scheduled_at;
    if (!publishedAt) throw new Error('Visible content article has no publication timestamp');
    const image = row.featured_media_asset_id ? media.get(row.featured_media_asset_id) : undefined;
    return {
      id: row.id,
      title: row.title,
      slug: row.slug,
      path: '/blog/' + encodeURIComponent(row.slug) + '/',
      excerpt: row.excerpt,
      featured: row.featured,
      featuredImage: image ? { ...image, alt: row.title } : null,
      publishedAt: publishedAt.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      categories: (categories.get(row.id) ?? [])
        .filter((item) => item.active)
        .map(content.publicTaxonomyView),
    };
  });
}

export async function articlePage(
  tx: TransactionContext,
  query: Record<string, unknown>,
  config: SecurityConfig,
): Promise<Schemas['PublicArticlePage']> {
  const page = typeof query['page'] === 'number' ? query['page'] : 1;
  const pageSize = typeof query['pageSize'] === 'number' ? query['pageSize'] : 12;
  const category = typeof query['category'] === 'string' ? query['category'] : undefined;
  const tag = typeof query['tag'] === 'string' ? query['tag'] : undefined;
  const result = await content.publicArticlePageRows(tx, page, pageSize, category, tag);
  return {
    items: await cardViews(tx, result.rows, config),
    pageInfo: {
      page,
      pageSize,
      total: result.total,
      pageCount: Math.ceil(result.total / pageSize),
    },
  };
}

export async function articleDetail(
  tx: TransactionContext,
  slug: string,
  config: SecurityConfig,
): Promise<Schemas['PublicArticleDetail']> {
  const result = await content.publicArticleBySlug(tx, slug);
  const row = requiredRow(result.rows[0]);
  const legacy = await content.importedArticleHtml(tx, row.id);
  const [cards, tags, authors, media] = await Promise.all([
    cardViews(tx, [row], config),
    content.articleTagRows(tx, [row.id]),
    content.authorsByIds(
      tx,
      [row.author_id, row.reviewer_id].filter((id): id is string => Boolean(id)),
    ),
    mediaViews(
      tx,
      [
        ...new Set(
          [row.og_media_asset_id, row.featured_media_asset_id].filter((id): id is string =>
            Boolean(id),
          ),
        ),
      ],
      config.mediaOrigin,
    ),
  ]);
  const author = row.author_id ? authors.get(row.author_id) : undefined;
  const reviewer = row.reviewer_id ? authors.get(row.reviewer_id) : undefined;
  const og = row.og_media_asset_id
    ? media.get(row.og_media_asset_id)
    : row.featured_media_asset_id
      ? media.get(row.featured_media_asset_id)
      : undefined;
  return {
    article: requiredRow(cards[0]),
    blocks: content.articleBlocks(row),
    legacyHtml: legacy
      ? legacy.replaceAll('/__daromarket_blog_asset__/', config.mediaOrigin + '/api/v1/media/')
      : null,
    tags: (tags.get(row.id) ?? []).filter((item) => item.active).map(content.publicTaxonomyView),
    author: author ? content.publicAuthorView(author) : null,
    reviewer: reviewer ? content.publicAuthorView(reviewer) : null,
    lastReviewedAt: row.last_reviewed_at?.toISOString() ?? null,
    seoTitle: row.seo_title?.trim() || row.title + ' | دارومارکت',
    seoDescription: row.seo_description?.trim() || row.excerpt,
    canonicalUrl: row.canonical_url,
    robotsIndex: row.robots_index,
    robotsFollow: row.robots_follow,
    ogTitle: row.og_title?.trim() || row.seo_title?.trim() || row.title,
    ogDescription: row.og_description?.trim() || row.seo_description?.trim() || row.excerpt,
    ogImage: og ? { ...og, alt: row.title } : null,
    redirectPath: result.redirectPath,
  };
}

export async function homeArticleCards(
  tx: TransactionContext,
  section: Schemas['HomeSectionAdmin'],
  limit: number,
  config: SecurityConfig,
): Promise<Schemas['PublicArticleCard'][]> {
  const source = section.readingsSource ?? 'latest';
  const rows = await content.homeArticleRows(
    tx,
    source,
    section.readingArticleIds,
    section.readingCategoryId,
    section.readingTagId,
    limit,
  );
  return cardViews(tx, rows, config);
}

export async function sitemap(tx: TransactionContext): Promise<Schemas['ArticleSitemap']> {
  return { items: await content.articleSitemapRows(tx) };
}
