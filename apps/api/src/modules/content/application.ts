import { randomUUID } from 'node:crypto';
export { importedArticleHtml } from './imported-article.js';
import { sql } from 'kysely';
import { DomainError, requireVersion, requiredRow } from '../../foundation/domain-error.js';
import { audit, type Schemas } from '../../foundation/records.js';
import type { Actor, TransactionContext } from '../../foundation/transaction.js';
import type { CursorPosition } from '../../foundation/cursor.js';

export type ArticleRow = {
  id: string;
  version: string;
  title: string;
  slug: string;
  excerpt: string;
  content_blocks: unknown;
  status: Schemas['ContentArticleStatus'];
  featured: boolean;
  featured_media_asset_id: string | null;
  author_id: string | null;
  reviewer_id: string | null;
  seo_title: string | null;
  seo_description: string | null;
  canonical_url: string | null;
  robots_index: boolean;
  robots_follow: boolean;
  og_title: string | null;
  og_description: string | null;
  og_media_asset_id: string | null;
  scheduled_at: Date | null;
  published_at: Date | null;
  last_reviewed_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

type TaxonomyRow = {
  id: string;
  version: string;
  name: string;
  slug: string;
  description: string | null;
  active: boolean;
  updated_at: Date;
};

type AuthorRow = {
  id: string;
  version: string;
  name: string;
  slug: string;
  bio: string | null;
  credentials: string | null;
  active: boolean;
  updated_at: Date;
};

const slugReserved = new Set(['category', 'tag', 'page', 'feed', 'sitemap']);

export function normalizeArticleSlug(value: string): string {
  const normalized = value
    .normalize('NFC')
    .replace(/\u064a/g, '\u06cc')
    .replace(/\u0643/g, '\u06a9')
    .replace(/[\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
    .replace(/[\u0660-\u0669]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .toLowerCase()
    .replace(/\p{M}+/gu, '')
    .replace(/\u200c+/gu, '-')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  const limited = [...normalized].slice(0, 180).join('').replace(/-+$/g, '');
  if (!limited || slugReserved.has(limited))
    throw new DomainError('ValidationError', { reasonCode: 'InvalidArticleSlug' });
  return limited;
}

function assertBlocks(blocks: readonly Schemas['ArticleBlock'][]): void {
  if (blocks.length > 200) throw new DomainError('ValidationError');
  for (const block of blocks) {
    const text = block.text.trim();
    if (block.type === 'bulleted_list') {
      if (text || block.items.length < 1 || block.items.some((item) => !item.trim()))
        throw new DomainError('ValidationError', { reasonCode: 'InvalidArticleBlock' });
      continue;
    }
    if (!text || block.items.length)
      throw new DomainError('ValidationError', { reasonCode: 'InvalidArticleBlock' });
  }
}

export function articleBlocks(row: ArticleRow): Schemas['ArticleBlock'][] {
  if (!Array.isArray(row.content_blocks)) throw new Error('Invalid content article block payload');
  return row.content_blocks as Schemas['ArticleBlock'][];
}

const articleSelect = sql<ArticleRow>`
  select id,version::text,title,slug,excerpt,content_blocks,status,featured,
    featured_media_asset_id,author_id,reviewer_id,seo_title,seo_description,canonical_url,
    robots_index,robots_follow,og_title,og_description,og_media_asset_id,scheduled_at,
    published_at,last_reviewed_at,created_at,updated_at
  from content_article
`;

function taxonomyView(row: TaxonomyRow): Schemas['ContentTaxonomyItem'] {
  return {
    id: row.id,
    version: row.version,
    name: row.name,
    slug: row.slug,
    description: row.description,
    active: row.active,
    updatedAt: row.updated_at.toISOString(),
  };
}

export function publicTaxonomyView(row: TaxonomyRow): Schemas['PublicContentTaxonomy'] {
  return { id: row.id, name: row.name, slug: row.slug, description: row.description };
}

function authorView(row: AuthorRow): Schemas['ContentAuthorItem'] {
  return {
    id: row.id,
    version: row.version,
    name: row.name,
    slug: row.slug,
    bio: row.bio,
    credentials: row.credentials,
    active: row.active,
    updatedAt: row.updated_at.toISOString(),
  };
}

export function publicAuthorView(row: AuthorRow): Schemas['PublicContentAuthor'] {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    bio: row.bio,
    credentials: row.credentials,
  };
}

export async function articleCategoryRows(
  tx: TransactionContext,
  articleIds: readonly string[],
): Promise<Map<string, TaxonomyRow[]>> {
  const result = new Map<string, TaxonomyRow[]>(articleIds.map((id) => [id, []]));
  if (!articleIds.length) return result;
  const rows = (
    await sql<TaxonomyRow & { article_id: string }>`
      select ac.article_id,c.id,c.version::text,c.name,c.slug,c.description,c.active,c.updated_at
      from content_article_category ac
      join content_category c on c.id=ac.category_id
      where ac.article_id in (${sql.join(articleIds)})
      order by ac.article_id,ac.position,c.id
    `.execute(tx)
  ).rows;
  for (const row of rows) result.get(row.article_id)?.push(row);
  return result;
}

export async function articleTagRows(
  tx: TransactionContext,
  articleIds: readonly string[],
): Promise<Map<string, TaxonomyRow[]>> {
  const result = new Map<string, TaxonomyRow[]>(articleIds.map((id) => [id, []]));
  if (!articleIds.length) return result;
  const rows = (
    await sql<TaxonomyRow & { article_id: string }>`
      select at.article_id,t.id,t.version::text,t.name,t.slug,null::text description,t.active,t.updated_at
      from content_article_tag at
      join content_tag t on t.id=at.tag_id
      where at.article_id in (${sql.join(articleIds)})
      order by at.article_id,at.position,t.id
    `.execute(tx)
  ).rows;
  for (const row of rows) result.get(row.article_id)?.push(row);
  return result;
}

export async function authorsByIds(
  tx: TransactionContext,
  ids: readonly string[],
): Promise<Map<string, AuthorRow>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const rows = (
    await sql<AuthorRow>`
      select id,version::text,name,slug,bio,credentials,active,updated_at
      from content_author where id in (${sql.join(unique)})
    `.execute(tx)
  ).rows;
  return new Map(rows.map((row) => [row.id, row]));
}

async function relationIds(
  tx: TransactionContext,
  articleId: string,
): Promise<{ categoryIds: string[]; tagIds: string[] }> {
  const [categories, tags] = await Promise.all([
    sql<{ id: string }>`
      select category_id id from content_article_category
      where article_id=${articleId} order by position
    `.execute(tx),
    sql<{ id: string }>`
      select tag_id id from content_article_tag
      where article_id=${articleId} order by position
    `.execute(tx),
  ]);
  return {
    categoryIds: categories.rows.map((row) => row.id),
    tagIds: tags.rows.map((row) => row.id),
  };
}

export async function getArticle(
  tx: TransactionContext,
  id: string,
): Promise<Schemas['AdminArticleDetail']> {
  const row = requiredRow(
    (await sql<ArticleRow>`${articleSelect} where id=${id}`.execute(tx)).rows[0],
  );
  const relations = await relationIds(tx, row.id);
  return {
    id: row.id,
    version: row.version,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    blocks: articleBlocks(row),
    status: row.status,
    featured: row.featured,
    featuredMediaAssetId: row.featured_media_asset_id,
    authorId: row.author_id,
    reviewerId: row.reviewer_id,
    ...relations,
    seoTitle: row.seo_title,
    seoDescription: row.seo_description,
    canonicalUrl: row.canonical_url,
    robotsIndex: row.robots_index,
    robotsFollow: row.robots_follow,
    ogTitle: row.og_title,
    ogDescription: row.og_description,
    ogMediaAssetId: row.og_media_asset_id,
    scheduledAt: row.scheduled_at?.toISOString() ?? null,
    publishedAt: row.published_at?.toISOString() ?? null,
    lastReviewedAt: row.last_reviewed_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

async function ensureSlugAvailable(
  tx: TransactionContext,
  slug: string,
  articleId?: string,
): Promise<void> {
  const direct = (
    await sql<{ id: string }>`
      select id from content_article where slug=${slug}
      ${articleId ? sql`and id<>${articleId}` : sql``}
      limit 1
    `.execute(tx)
  ).rows[0];
  if (direct) throw new DomainError('Conflict', { reasonCode: 'ArticleSlugExists' });
  const redirect = (
    await sql<{ article_id: string }>`
      select article_id from content_article_redirect where previous_slug=${slug} limit 1
    `.execute(tx)
  ).rows[0];
  if (redirect && redirect.article_id !== articleId)
    throw new DomainError('Conflict', { reasonCode: 'ArticleSlugReservedByRedirect' });
}

async function validateRelations(
  tx: TransactionContext,
  input: Schemas['ArticleWrite'],
): Promise<void> {
  if (input.authorId || input.reviewerId) {
    const ids = [
      ...new Set([input.authorId, input.reviewerId].filter((id): id is string => Boolean(id))),
    ];
    const rows = (
      await sql<{ id: string }>`
        select id from content_author where id in (${sql.join(ids)}) and active
      `.execute(tx)
    ).rows;
    if (rows.length !== ids.length)
      throw new DomainError('ValidationError', { reasonCode: 'ActiveContentAuthorRequired' });
  }
  if (input.authorId && input.reviewerId && input.authorId === input.reviewerId)
    throw new DomainError('ValidationError', { reasonCode: 'ReviewerMustDifferFromAuthor' });
  if (input.categoryIds.length) {
    const rows = (
      await sql<{ id: string }>`
        select id from content_category where id in (${sql.join(input.categoryIds)}) and active
      `.execute(tx)
    ).rows;
    if (rows.length !== input.categoryIds.length)
      throw new DomainError('ValidationError', {
        reasonCode: 'ActiveContentCategoryRequired',
      });
  }
  if (input.tagIds.length) {
    const rows = (
      await sql<{ id: string }>`
        select id from content_tag where id in (${sql.join(input.tagIds)}) and active
      `.execute(tx)
    ).rows;
    if (rows.length !== input.tagIds.length)
      throw new DomainError('ValidationError', { reasonCode: 'ActiveContentTagRequired' });
  }
}

async function replaceRelations(
  tx: TransactionContext,
  articleId: string,
  input: Pick<Schemas['ArticleWrite'], 'categoryIds' | 'tagIds'>,
): Promise<void> {
  await sql`delete from content_article_category where article_id=${articleId}`.execute(tx);
  await sql`delete from content_article_tag where article_id=${articleId}`.execute(tx);
  for (const [position, categoryId] of input.categoryIds.entries())
    await sql`
      insert into content_article_category(article_id,category_id,position)
      values(${articleId},${categoryId},${position})
    `.execute(tx);
  for (const [position, tagId] of input.tagIds.entries())
    await sql`
      insert into content_article_tag(article_id,tag_id,position)
      values(${articleId},${tagId},${position})
    `.execute(tx);
}

function optionalDate(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new DomainError('ValidationError');
  return date;
}

async function snapshotRevision(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  reason: string,
): Promise<void> {
  const before = await getArticle(tx, id);
  await sql`
    insert into content_article_revision(
      id,article_id,article_version,snapshot,reason,actor_principal_id
    ) values(
      ${randomUUID()},${id},${before.version}::bigint,${JSON.stringify(before)}::jsonb,
      ${reason},${actor.principalId}
    )
  `.execute(tx);
}

export async function createArticle(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['ArticleWrite'],
): Promise<Schemas['AdminArticleDetail']> {
  if (!actor.principalId) throw new DomainError('PermissionDenied');
  const title = input.title.trim();
  const excerpt = input.excerpt.trim();
  const slug = normalizeArticleSlug(input.slug);
  const reason = input.reason.trim();
  if (!title || !excerpt || !reason) throw new DomainError('ValidationError');
  assertBlocks(input.blocks);
  await ensureSlugAvailable(tx, slug);
  await validateRelations(tx, input);
  const id = randomUUID();
  await sql`
    insert into content_article(
      id,title,slug,excerpt,content_blocks,status,featured,featured_media_asset_id,
      author_id,reviewer_id,seo_title,seo_description,canonical_url,robots_index,robots_follow,
      og_title,og_description,og_media_asset_id,last_reviewed_at,created_by,updated_by
    ) values(
      ${id},${title},${slug},${excerpt},${JSON.stringify(input.blocks)}::jsonb,'draft',
      ${input.featured},${input.featuredMediaAssetId},${input.authorId},${input.reviewerId},
      ${input.seoTitle?.trim() || null},${input.seoDescription?.trim() || null},
      ${input.canonicalUrl?.trim() || null},${input.robotsIndex},${input.robotsFollow},
      ${input.ogTitle?.trim() || null},${input.ogDescription?.trim() || null},
      ${input.ogMediaAssetId},${optionalDate(input.lastReviewedAt)},${actor.principalId},
      ${actor.principalId}
    )
  `.execute(tx);
  await replaceRelations(tx, id, input);
  await audit(tx, actor, 'content.article.create', 'ContentArticle', id, ['article'], reason);
  return getArticle(tx, id);
}

export async function updateArticle(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['ArticleWrite'],
): Promise<Schemas['AdminArticleDetail']> {
  if (!actor.principalId) throw new DomainError('PermissionDenied');
  const current = requiredRow(
    (
      await sql<{ version: string; slug: string; status: Schemas['ContentArticleStatus'] }>`
        select version::text,slug,status from content_article where id=${id} for update
      `.execute(tx)
    ).rows[0],
  );
  requireVersion(current.version, expected);
  // Imported WordPress rich HTML is preserved separately from editor blocks.
  // Refuse an ArticleWrite until a rich HTML-aware editor is available: the
  // existing block editor would otherwise appear to save but not change the
  // public page (or silently discard source fidelity).
  const existingLegacy = await sql<{ present: boolean }>`
    select exists(
      select 1 from content_article_wordpress_legacy where article_id=${id}
    ) present
  `.execute(tx);
  if (existingLegacy.rows[0]?.present)
    throw new DomainError('InvalidStateTransition', { reasonCode: 'LegacyHtmlEditorRequired' });
  const title = input.title.trim();
  const excerpt = input.excerpt.trim();
  const reason = input.reason.trim();
  const slug = normalizeArticleSlug(input.slug);
  if (!title || !excerpt || !reason) throw new DomainError('ValidationError');
  assertBlocks(input.blocks);
  await ensureSlugAvailable(tx, slug, id);
  await validateRelations(tx, input);
  await snapshotRevision(tx, actor, id, reason);

  if (slug !== current.slug) {
    await sql`
      delete from content_article_redirect where previous_slug=${slug} and article_id=${id}
    `.execute(tx);
    await sql`
      insert into content_article_redirect(id,article_id,previous_slug,created_by)
      values(${randomUUID()},${id},${current.slug},${actor.principalId})
      on conflict(previous_slug) do nothing
    `.execute(tx);
  }

  await sql`
    update content_article set
      title=${title},slug=${slug},excerpt=${excerpt},
      content_blocks=${JSON.stringify(input.blocks)}::jsonb,featured=${input.featured},
      featured_media_asset_id=${input.featuredMediaAssetId},author_id=${input.authorId},
      reviewer_id=${input.reviewerId},seo_title=${input.seoTitle?.trim() || null},
      seo_description=${input.seoDescription?.trim() || null},
      canonical_url=${input.canonicalUrl?.trim() || null},robots_index=${input.robotsIndex},
      robots_follow=${input.robotsFollow},og_title=${input.ogTitle?.trim() || null},
      og_description=${input.ogDescription?.trim() || null},
      og_media_asset_id=${input.ogMediaAssetId},
      last_reviewed_at=${optionalDate(input.lastReviewedAt)},
      version=version+1,updated_at=now(),updated_by=${actor.principalId}
    where id=${id}
  `.execute(tx);
  await replaceRelations(tx, id, input);
  await audit(tx, actor, 'content.article.update', 'ContentArticle', id, ['article'], reason);
  return getArticle(tx, id);
}

async function assertPublishReady(tx: TransactionContext, id: string): Promise<void> {
  const article = await getArticle(tx, id);
  if (!article.blocks.length || !article.authorId || !article.categoryIds.length)
    throw new DomainError('PublishNotReady', {
      reasonCode: 'ArticleEditorialRequirementsMissing',
    });
  if (article.lastReviewedAt && !article.reviewerId)
    throw new DomainError('PublishNotReady', { reasonCode: 'MedicalReviewerRequired' });
}

export async function publishArticle(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['ArticlePublishCommand'],
): Promise<Schemas['AdminArticleDetail']> {
  if (!actor.principalId) throw new DomainError('PermissionDenied');
  const current = requiredRow(
    (
      await sql<{ version: string; status: Schemas['ContentArticleStatus'] }>`
        select version::text,status from content_article where id=${id} for update
      `.execute(tx)
    ).rows[0],
  );
  requireVersion(current.version, expected);
  const reason = input.reason.trim();
  if (!reason) throw new DomainError('ValidationError');
  await assertPublishReady(tx, id);
  await snapshotRevision(tx, actor, id, reason);
  const requested = optionalDate(input.publishAt);
  const scheduled = Boolean(requested && requested.getTime() > Date.now());
  if (scheduled) {
    await sql`
      update content_article set status='scheduled',scheduled_at=${requested},
        version=version+1,updated_at=now(),updated_by=${actor.principalId}
      where id=${id}
    `.execute(tx);
  } else {
    await sql`
      update content_article set status='published',scheduled_at=null,
        published_at=coalesce(published_at,now()),version=version+1,updated_at=now(),
        updated_by=${actor.principalId}
      where id=${id}
    `.execute(tx);
  }
  await audit(
    tx,
    actor,
    scheduled ? 'content.article.schedule' : 'content.article.publish',
    'ContentArticle',
    id,
    ['status'],
    reason,
  );
  return getArticle(tx, id);
}

export async function archiveArticle(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['ArticleArchiveCommand'],
): Promise<Schemas['AdminArticleDetail']> {
  if (!actor.principalId) throw new DomainError('PermissionDenied');
  const current = requiredRow(
    (
      await sql<{ version: string; status: Schemas['ContentArticleStatus'] }>`
        select version::text,status from content_article where id=${id} for update
      `.execute(tx)
    ).rows[0],
  );
  requireVersion(current.version, expected);
  if (current.status === 'archived') throw new DomainError('InvalidStateTransition');
  const reason = input.reason.trim();
  if (!reason) throw new DomainError('ValidationError');
  await snapshotRevision(tx, actor, id, reason);
  await sql`
    update content_article set status='archived',scheduled_at=null,version=version+1,
      updated_at=now(),updated_by=${actor.principalId} where id=${id}
  `.execute(tx);
  await audit(tx, actor, 'content.article.archive', 'ContentArticle', id, ['status'], reason);
  return getArticle(tx, id);
}

export type AdminArticleListResult = {
  items: Schemas['AdminArticleListItem'][];
  hasNextPage: boolean;
  nextPosition: CursorPosition | null;
};

export async function listArticles(
  tx: TransactionContext,
  query: Record<string, unknown>,
  position: CursorPosition | null,
): Promise<AdminArticleListResult> {
  const limit = typeof query['limit'] === 'number' ? Math.min(query['limit'], 100) : 25;
  const q = typeof query['q'] === 'string' ? query['q'].trim() : '';
  const status = typeof query['status'] === 'string' ? query['status'] : '';
  const rows = (
    await sql<ArticleRow & { author_name: string | null }>`
      select a.id,a.version::text,a.title,a.slug,a.excerpt,a.content_blocks,a.status,a.featured,
        a.featured_media_asset_id,a.author_id,a.reviewer_id,a.seo_title,a.seo_description,
        a.canonical_url,a.robots_index,a.robots_follow,a.og_title,a.og_description,
        a.og_media_asset_id,a.scheduled_at,a.published_at,a.last_reviewed_at,a.created_at,a.updated_at,
        au.name author_name
      from content_article a
      left join content_author au on au.id=a.author_id
      where (${q}='' or a.title ilike '%' || ${q} || '%' or a.slug ilike '%' || ${q} || '%')
        and (${status}='' or a.status=${status})
        ${position ? sql`and (a.updated_at,a.id)<(${new Date(position.sort)}::timestamptz,${position.id}::uuid)` : sql``}
      order by a.updated_at desc,a.id desc
      limit ${limit + 1}
    `.execute(tx)
  ).rows;
  const hasNextPage = rows.length > limit;
  const visible = rows.slice(0, limit);
  const last = visible.at(-1);
  return {
    items: visible.map((row) => ({
      id: row.id,
      version: row.version,
      title: row.title,
      slug: row.slug,
      status: row.status,
      featured: row.featured,
      authorName: row.author_name,
      publishedAt: row.published_at?.toISOString() ?? null,
      scheduledAt: row.scheduled_at?.toISOString() ?? null,
      updatedAt: row.updated_at.toISOString(),
    })),
    hasNextPage,
    nextPosition: hasNextPage && last ? { id: last.id, sort: last.updated_at.toISOString() } : null,
  };
}

function assertTaxonomySlug(value: string): string {
  return normalizeArticleSlug(value);
}

async function listTaxonomy(
  tx: TransactionContext,
  table: 'content_category' | 'content_tag',
): Promise<Schemas['ContentTaxonomyList']> {
  const rows = (
    await sql<TaxonomyRow>`
      select id,version::text,name,slug,
        ${table === 'content_category' ? sql.ref('description') : sql`null::text`} description,
        active,updated_at
      from ${sql.table(table)}
      order by active desc,name,id
    `.execute(tx)
  ).rows;
  return { items: rows.map(taxonomyView) };
}

export const listCategories = (tx: TransactionContext) => listTaxonomy(tx, 'content_category');
export const listTags = (tx: TransactionContext) => listTaxonomy(tx, 'content_tag');

async function createTaxonomy(
  tx: TransactionContext,
  actor: Actor,
  table: 'content_category' | 'content_tag',
  entity: 'ContentCategory' | 'ContentTag',
  input: Schemas['ContentTaxonomyWrite'],
): Promise<Schemas['ContentTaxonomyItem']> {
  if (!actor.principalId) throw new DomainError('PermissionDenied');
  const id = randomUUID();
  const name = input.name.trim();
  const slug = assertTaxonomySlug(input.slug);
  const reason = input.reason.trim();
  if (!name || !reason) throw new DomainError('ValidationError');
  const duplicate = (
    await sql<{ id: string }>`
      select id from ${sql.table(table)} where slug=${slug} or lower(name)=lower(${name}) limit 1
    `.execute(tx)
  ).rows[0];
  if (duplicate) throw new DomainError('Conflict', { reasonCode: 'ContentTaxonomyExists' });
  if (table === 'content_category')
    await sql`
      insert into content_category(id,name,slug,description,active,created_by,updated_by)
      values(${id},${name},${slug},${input.description?.trim() || null},${input.active},
        ${actor.principalId},${actor.principalId})
    `.execute(tx);
  else
    await sql`
      insert into content_tag(id,name,slug,active,created_by,updated_by)
      values(${id},${name},${slug},${input.active},${actor.principalId},${actor.principalId})
    `.execute(tx);
  await audit(tx, actor, 'content.taxonomy.create', entity, id, ['taxonomy'], reason);
  const list = await listTaxonomy(tx, table);
  return requiredRow(list.items.find((item) => item.id === id));
}

async function updateTaxonomy(
  tx: TransactionContext,
  actor: Actor,
  table: 'content_category' | 'content_tag',
  entity: 'ContentCategory' | 'ContentTag',
  id: string,
  expected: string | undefined,
  input: Schemas['ContentTaxonomyWrite'],
): Promise<Schemas['ContentTaxonomyItem']> {
  if (!actor.principalId) throw new DomainError('PermissionDenied');
  const current = requiredRow(
    (
      await sql<{ version: string }>`
        select version::text from ${sql.table(table)} where id=${id} for update
      `.execute(tx)
    ).rows[0],
  );
  requireVersion(current.version, expected);
  const name = input.name.trim();
  const slug = assertTaxonomySlug(input.slug);
  const reason = input.reason.trim();
  if (!name || !reason) throw new DomainError('ValidationError');
  const duplicate = (
    await sql<{ id: string }>`
      select id from ${sql.table(table)}
      where id<>${id} and (slug=${slug} or lower(name)=lower(${name})) limit 1
    `.execute(tx)
  ).rows[0];
  if (duplicate) throw new DomainError('Conflict', { reasonCode: 'ContentTaxonomyExists' });
  if (table === 'content_category')
    await sql`
      update content_category set name=${name},slug=${slug},
        description=${input.description?.trim() || null},active=${input.active},
        version=version+1,updated_at=now(),updated_by=${actor.principalId} where id=${id}
    `.execute(tx);
  else
    await sql`
      update content_tag set name=${name},slug=${slug},active=${input.active},
        version=version+1,updated_at=now(),updated_by=${actor.principalId} where id=${id}
    `.execute(tx);
  await audit(tx, actor, 'content.taxonomy.update', entity, id, ['taxonomy'], reason);
  const list = await listTaxonomy(tx, table);
  return requiredRow(list.items.find((item) => item.id === id));
}

export const createCategory = (
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['ContentTaxonomyWrite'],
) => createTaxonomy(tx, actor, 'content_category', 'ContentCategory', input);

export const updateCategory = (
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['ContentTaxonomyWrite'],
) => updateTaxonomy(tx, actor, 'content_category', 'ContentCategory', id, expected, input);

export const createTag = (
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['ContentTaxonomyWrite'],
) => createTaxonomy(tx, actor, 'content_tag', 'ContentTag', input);

export const updateTag = (
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['ContentTaxonomyWrite'],
) => updateTaxonomy(tx, actor, 'content_tag', 'ContentTag', id, expected, input);

export async function listAuthors(tx: TransactionContext): Promise<Schemas['ContentAuthorList']> {
  const rows = (
    await sql<AuthorRow>`
      select id,version::text,name,slug,bio,credentials,active,updated_at
      from content_author order by active desc,name,id
    `.execute(tx)
  ).rows;
  return { items: rows.map(authorView) };
}

export async function createAuthor(
  tx: TransactionContext,
  actor: Actor,
  input: Schemas['ContentAuthorWrite'],
): Promise<Schemas['ContentAuthorItem']> {
  if (!actor.principalId) throw new DomainError('PermissionDenied');
  const id = randomUUID();
  const name = input.name.trim();
  const slug = assertTaxonomySlug(input.slug);
  const reason = input.reason.trim();
  if (!name || !reason) throw new DomainError('ValidationError');
  const exists = (
    await sql<{ id: string }>`
      select id from content_author where slug=${slug} or lower(name)=lower(${name}) limit 1
    `.execute(tx)
  ).rows[0];
  if (exists) throw new DomainError('Conflict', { reasonCode: 'ContentAuthorExists' });
  await sql`
    insert into content_author(id,name,slug,bio,credentials,active,created_by,updated_by)
    values(${id},${name},${slug},${input.bio?.trim() || null},
      ${input.credentials?.trim() || null},${input.active},${actor.principalId},
      ${actor.principalId})
  `.execute(tx);
  await audit(tx, actor, 'content.author.create', 'ContentAuthor', id, ['author'], reason);
  return requiredRow((await listAuthors(tx)).items.find((item) => item.id === id));
}

export async function updateAuthor(
  tx: TransactionContext,
  actor: Actor,
  id: string,
  expected: string | undefined,
  input: Schemas['ContentAuthorWrite'],
): Promise<Schemas['ContentAuthorItem']> {
  if (!actor.principalId) throw new DomainError('PermissionDenied');
  const current = requiredRow(
    (
      await sql<{ version: string }>`
        select version::text from content_author where id=${id} for update
      `.execute(tx)
    ).rows[0],
  );
  requireVersion(current.version, expected);
  const name = input.name.trim();
  const slug = assertTaxonomySlug(input.slug);
  const reason = input.reason.trim();
  if (!name || !reason) throw new DomainError('ValidationError');
  const exists = (
    await sql<{ id: string }>`
      select id from content_author
      where id<>${id} and (slug=${slug} or lower(name)=lower(${name})) limit 1
    `.execute(tx)
  ).rows[0];
  if (exists) throw new DomainError('Conflict', { reasonCode: 'ContentAuthorExists' });
  await sql`
    update content_author set name=${name},slug=${slug},bio=${input.bio?.trim() || null},
      credentials=${input.credentials?.trim() || null},active=${input.active},
      version=version+1,updated_at=now(),updated_by=${actor.principalId} where id=${id}
  `.execute(tx);
  await audit(tx, actor, 'content.author.update', 'ContentAuthor', id, ['author'], reason);
  return requiredRow((await listAuthors(tx)).items.find((item) => item.id === id));
}

const publicPredicate = sql`
  (status='published' or (status='scheduled' and scheduled_at<=now()))
`;

export type PublicArticleQueryResult = {
  rows: ArticleRow[];
  total: number;
  redirectPath: string | null;
};

export async function publicArticlePageRows(
  tx: TransactionContext,
  page: number,
  pageSize: number,
  categorySlug?: string,
  tagSlug?: string,
): Promise<PublicArticleQueryResult> {
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 1000 ||
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 50
  )
    throw new DomainError('ValidationError');
  const where = sql`
    ${publicPredicate}
    ${
      categorySlug
        ? sql`and exists(
      select 1 from content_article_category ac join content_category c on c.id=ac.category_id
      where ac.article_id=content_article.id and c.active and c.slug=${normalizeArticleSlug(categorySlug)}
    )`
        : sql``
    }
    ${
      tagSlug
        ? sql`and exists(
      select 1 from content_article_tag at join content_tag t on t.id=at.tag_id
      where at.article_id=content_article.id and t.active and t.slug=${normalizeArticleSlug(tagSlug)}
    )`
        : sql``
    }
  `;
  const total =
    (
      await sql<{ total: number }>`
      select count(*)::int total from content_article where ${where}
    `.execute(tx)
    ).rows[0]?.total ?? 0;
  const pageCount = Math.ceil(total / pageSize);
  if (total > 0 && page > pageCount) throw new DomainError('ResourceNotFound');
  const rows = (
    await sql<ArticleRow>`
      ${articleSelect} where ${where}
      order by coalesce(published_at,scheduled_at) desc,id desc
      limit ${pageSize} offset ${(page - 1) * pageSize}
    `.execute(tx)
  ).rows;
  return { rows, total, redirectPath: null };
}

export async function publicArticleBySlug(
  tx: TransactionContext,
  slugInput: string,
): Promise<PublicArticleQueryResult> {
  const slug = normalizeArticleSlug(slugInput);
  let redirectPath: string | null = null;
  let row = (
    await sql<ArticleRow>`
      ${articleSelect} where slug=${slug} and ${publicPredicate} limit 1
    `.execute(tx)
  ).rows[0];
  if (!row) {
    const redirect = (
      await sql<{ article_id: string }>`
        select article_id from content_article_redirect where previous_slug=${slug} limit 1
      `.execute(tx)
    ).rows[0];
    if (redirect) {
      row = (
        await sql<ArticleRow>`
          ${articleSelect} where id=${redirect.article_id} and ${publicPredicate} limit 1
        `.execute(tx)
      ).rows[0];
      if (row) redirectPath = '/blog/' + encodeURIComponent(row.slug) + '/';
    }
  }
  if (!row) throw new DomainError('ResourceNotFound');
  return { rows: [row], total: 1, redirectPath };
}

export async function homeArticleRows(
  tx: TransactionContext,
  source: 'latest' | 'manual' | 'category' | 'tag' | 'featured',
  articleIds: readonly string[],
  categoryId: string | null,
  tagId: string | null,
  limit: number,
): Promise<ArticleRow[]> {
  const safeLimit = Math.max(1, Math.min(limit, 8));
  if (source === 'manual') {
    if (!articleIds.length) return [];
    const rows = (
      await sql<ArticleRow>`
        ${articleSelect}
        where id in (${sql.join(articleIds)}) and ${publicPredicate}
      `.execute(tx)
    ).rows;
    const byId = new Map(rows.map((row) => [row.id, row]));
    return articleIds.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])).slice(0, safeLimit);
  }
  return (
    await sql<ArticleRow>`
      ${articleSelect}
      where ${publicPredicate}
        ${source === 'featured' ? sql`and featured` : sql``}
        ${
          source === 'category' && categoryId
            ? sql`and exists(
          select 1 from content_article_category ac
          where ac.article_id=content_article.id and ac.category_id=${categoryId}
        )`
            : sql``
        }
        ${
          source === 'tag' && tagId
            ? sql`and exists(
          select 1 from content_article_tag at
          where at.article_id=content_article.id and at.tag_id=${tagId}
        )`
            : sql``
        }
      order by coalesce(published_at,scheduled_at) desc,id desc
      limit ${safeLimit}
    `.execute(tx)
  ).rows;
}

export async function articleSitemapRows(
  tx: TransactionContext,
): Promise<Array<{ path: string; updatedAt: string }>> {
  const rows = (
    await sql<{ slug: string; updated_at: Date }>`
      select slug,updated_at from content_article
      where ${publicPredicate} and robots_index
      order by updated_at desc,id desc
      limit 10000
    `.execute(tx)
  ).rows;
  return rows.map((row) => ({
    path: '/blog/' + encodeURIComponent(row.slug) + '/',
    updatedAt: row.updated_at.toISOString(),
  }));
}
