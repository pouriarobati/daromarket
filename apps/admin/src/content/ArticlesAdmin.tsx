import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import {
  AdminFileInput,
  StatusBadge,
  errorMessage,
  uploadReadyMedia,
} from '../merchandising/AdminUi.js';
import { JalaliDateTimeField } from '../date/JalaliDateTimeField.js';
import { formatPersianDateTime } from '../date/persian.js';
import { move } from '../reorder.js';
import './articles-admin.css';

type S = components['schemas'];
type Block = S['ArticleBlock'];
type Article = S['AdminArticleDetail'];

type Draft = {
  title: string;
  slug: string;
  excerpt: string;
  blocks: Block[];
  featured: boolean;
  featuredMediaAssetId: string | null;
  authorId: string | null;
  reviewerId: string | null;
  categoryIds: string[];
  tagIds: string[];
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  robotsIndex: boolean;
  robotsFollow: boolean;
  ogTitle: string;
  ogDescription: string;
  ogMediaAssetId: string | null;
  lastReviewedAt: string | null;
};

const blankDraft = (): Draft => ({
  title: '',
  slug: '',
  excerpt: '',
  blocks: [],
  featured: false,
  featuredMediaAssetId: null,
  authorId: null,
  reviewerId: null,
  categoryIds: [],
  tagIds: [],
  seoTitle: '',
  seoDescription: '',
  canonicalUrl: '',
  robotsIndex: true,
  robotsFollow: true,
  ogTitle: '',
  ogDescription: '',
  ogMediaAssetId: null,
  lastReviewedAt: null,
});

function fromArticle(article: Article): Draft {
  return {
    title: article.title,
    slug: article.slug,
    excerpt: article.excerpt,
    blocks: article.blocks,
    featured: article.featured,
    featuredMediaAssetId: article.featuredMediaAssetId,
    authorId: article.authorId,
    reviewerId: article.reviewerId,
    categoryIds: article.categoryIds,
    tagIds: article.tagIds,
    seoTitle: article.seoTitle ?? '',
    seoDescription: article.seoDescription ?? '',
    canonicalUrl: article.canonicalUrl ?? '',
    robotsIndex: article.robotsIndex,
    robotsFollow: article.robotsFollow,
    ogTitle: article.ogTitle ?? '',
    ogDescription: article.ogDescription ?? '',
    ogMediaAssetId: article.ogMediaAssetId,
    lastReviewedAt: article.lastReviewedAt,
  };
}

function newBlock(type: Block['type']): Block {
  return {
    type,
    text: type === 'bulleted_list' ? '' : 'متن جدید',
    items: type === 'bulleted_list' ? ['آیتم جدید'] : [],
  };
}

function MultiChoice({
  label,
  values,
  options,
  disabled,
  onChange,
}: {
  label: string;
  values: string[];
  options: Array<{ id: string; label: string }>;
  disabled?: boolean;
  onChange: (ids: string[]) => void;
}) {
  return (
    <label>
      {label}
      <select
        multiple
        value={values}
        disabled={disabled}
        onChange={(event) =>
          onChange(Array.from(event.currentTarget.selectedOptions, (option) => option.value))
        }
      >
        {options.map((option) => (
          <option value={option.id} key={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function ArticleList({ capabilities }: { capabilities: string[] }) {
  const canEdit = capabilities.includes('content.edit');
  const [items, setItems] = useState<S['AdminArticleListItem'][]>();
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<S['ContentArticleStatus'] | ''>('');
  const [cursor, setCursor] = useState<string | undefined>();
  const [message, setMessage] = useState('');

  async function load(next?: string) {
    setMessage('');
    const result = await api.call('admin.content.article.list', {
      query: {
        limit: 30,
        ...(q.trim() ? { q: q.trim() } : {}),
        ...(status ? { status } : {}),
        ...(next ? { cursor: next } : {}),
      },
    });
    setItems(result.items);
    setNextCursor(result.pageInfo.nextCursor);
    setCursor(next);
  }

  useEffect(() => {
    void load().catch((error) => setMessage(errorMessage(error)));
  }, []);

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">محتوا / خواندنی‌ها</p>
          <h1>خواندنی‌ها</h1>
          <p>مقاله‌ها، وضعیت انتشار، نویسنده و SEO از این بخش مدیریت می‌شوند.</p>
        </div>
        {canEdit && (
          <Link className="button button--primary" to="/content/articles/new">
            + ایجاد مطلب
          </Link>
        )}
      </div>

      <section className="panel-card articles-list__filters">
        <form
          className="inline-controls articles-list__filter-form"
          onSubmit={(event) => {
            event.preventDefault();
            void load().catch((error) => setMessage(errorMessage(error)));
          }}
        >
          <input
            className="articles-list__search"
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="جست‌وجوی عنوان یا اسلاگ"
            aria-label="جست‌وجوی مطالب"
          />
          <select
            className="articles-list__status-filter"
            value={status}
            onChange={(event) => setStatus(event.target.value as S['ContentArticleStatus'] | '')}
            aria-label="وضعیت انتشار"
          >
            <option value="">همه وضعیت‌ها</option>
            <option value="draft">پیش‌نویس</option>
            <option value="scheduled">زمان‌بندی‌شده</option>
            <option value="published">منتشرشده</option>
            <option value="archived">آرشیوشده</option>
          </select>
          <button className="button button--primary articles-list__apply" type="submit">
            اعمال فیلتر
          </button>
        </form>
      </section>

      {message && <p role="alert">{message}</p>}
      {!items ? (
        <p role="status">در حال دریافت مطالب…</p>
      ) : items.length === 0 ? (
        <div className="empty-state">مطلبی با این فیلتر پیدا نشد.</div>
      ) : (
        <section className="panel-card articles-list__results" aria-label="فهرست خواندنی‌ها">
          <div className="articles-list__summary">
            <h2>فهرست مطالب</h2>
            <span>{items.length.toLocaleString('fa-IR')} مطلب در این صفحه</span>
          </div>
          <div
            className="data-table-wrap articles-list__table-wrap"
            tabIndex={0}
            aria-label="جدول مطالب؛ برای دیدن تمام ستون‌ها به صورت افقی پیمایش کنید"
          >
            <table className="data-table articles-list__table" aria-label="مقالات دارومارکت">
              <thead>
                <tr>
                  <th>عنوان</th>
                  <th>وضعیت</th>
                  <th>نویسنده</th>
                  <th>انتشار</th>
                  <th>آخرین تغییر</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                {items.map((article) => (
                  <tr key={article.id}>
                    <td className="articles-list__title-cell">
                      <Link
                        className="articles-list__title"
                        title={article.title}
                        to={'/content/articles/' + article.id}
                      >
                        {article.title}
                      </Link>
                      <small
                        className="articles-list__slug"
                        dir="ltr"
                        title={'/blog/' + article.slug + '/'}
                      >
                        /blog/{article.slug}/
                      </small>
                    </td>
                    <td className="articles-list__status-cell">
                      <StatusBadge status={article.status} />
                      {article.featured && <small>ویژه</small>}
                    </td>
                    <td className="articles-list__author-cell">{article.authorName ?? '—'}</td>
                    <td className="articles-list__date-cell">
                      {article.publishedAt || article.scheduledAt ? (
                        <time dateTime={article.publishedAt ?? article.scheduledAt ?? undefined}>
                          {formatPersianDateTime(article.publishedAt ?? article.scheduledAt!)}
                        </time>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="articles-list__date-cell">
                      <time dateTime={article.updatedAt}>
                        {formatPersianDateTime(article.updatedAt)}
                      </time>
                    </td>
                    <td className="articles-list__actions-cell">
                      <Link
                        className="button articles-list__edit-link"
                        to={'/content/articles/' + article.id}
                      >
                        مشاهده و ویرایش
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="inline-controls articles-list__pagination">
            {cursor && (
              <button
                className="button"
                type="button"
                onClick={() => void load().catch((error) => setMessage(errorMessage(error)))}
              >
                صفحه اول
              </button>
            )}
            {nextCursor && (
              <button
                className="button"
                type="button"
                onClick={() =>
                  void load(nextCursor).catch((error) => setMessage(errorMessage(error)))
                }
              >
                صفحه بعد
              </button>
            )}
          </div>
        </section>
      )}
    </>
  );
}

function BlockEditor({
  blocks,
  disabled,
  onChange,
}: {
  blocks: Block[];
  disabled: boolean;
  onChange: (blocks: Block[]) => void;
}) {
  const patch = (index: number, value: Partial<Block>) =>
    onChange(
      blocks.map((block, position) => (position === index ? { ...block, ...value } : block)),
    );

  return (
    <section className="panel-card">
      <div className="panel-card__heading">
        <div>
          <h2>محتوای مقاله</h2>
          <p>محتوا به‌صورت block ذخیره می‌شود و HTML خام اجرا نمی‌شود.</p>
        </div>
      </div>

      <div className="template-sections">
        {blocks.map((block, index) => (
          <article className="template-section-card" key={index}>
            <header>
              <span className="template-section-card__index">{index + 1}</span>
              <select
                disabled={disabled}
                value={block.type}
                onChange={(event) => {
                  const next = newBlock(event.target.value as Block['type']);
                  patch(index, next);
                }}
              >
                <option value="paragraph">پاراگراف</option>
                <option value="heading2">تیتر H2</option>
                <option value="heading3">تیتر H3</option>
                <option value="bulleted_list">لیست</option>
                <option value="quote">نقل‌قول</option>
                <option value="callout">کال‌اوت</option>
              </select>
              {!disabled && (
                <div className="template-section-card__actions">
                  <button
                    type="button"
                    aria-label={`انتقال بلوک ${(index + 1).toLocaleString('fa-IR')} به بالا`}
                    disabled={index === 0}
                    onClick={() => onChange(move(blocks, index, -1))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`انتقال بلوک ${(index + 1).toLocaleString('fa-IR')} به پایین`}
                    disabled={index === blocks.length - 1}
                    onClick={() => onChange(move(blocks, index, 1))}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label={`حذف بلوک ${(index + 1).toLocaleString('fa-IR')}`}
                    className="button--danger-outline"
                    onClick={() => onChange(blocks.filter((_, position) => position !== index))}
                  >
                    حذف
                  </button>
                </div>
              )}
            </header>

            {block.type === 'bulleted_list' ? (
              <label>
                آیتم‌ها؛ هر خط یک آیتم
                <textarea
                  rows={6}
                  disabled={disabled}
                  value={block.items.join('\n')}
                  onChange={(event) =>
                    patch(index, {
                      text: '',
                      items: event.target.value
                        .split('\n')
                        .map((item) => item.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </label>
            ) : (
              <label>
                متن
                <textarea
                  rows={block.type === 'paragraph' ? 7 : 3}
                  disabled={disabled}
                  value={block.text}
                  onChange={(event) => patch(index, { text: event.target.value, items: [] })}
                />
              </label>
            )}
          </article>
        ))}
      </div>

      {!disabled && (
        <div className="inline-controls">
          {(
            [
              ['paragraph', 'پاراگراف'],
              ['heading2', 'H2'],
              ['heading3', 'H3'],
              ['bulleted_list', 'لیست'],
              ['quote', 'نقل‌قول'],
              ['callout', 'کال‌اوت'],
            ] as const
          ).map(([type, label]) => (
            <button
              type="button"
              className="button"
              key={type}
              onClick={() => onChange([...blocks, newBlock(type)])}
            >
              + {label}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function ArticlePreview({ draft }: { draft: Draft }) {
  return (
    <section className="panel-card article-admin-preview" dir="rtl">
      <p className="breadcrumb">پیش‌نمایش محتوایی</p>
      <h1>{draft.title || 'عنوان مطلب'}</h1>
      <p>{draft.excerpt || 'خلاصه مطلب اینجا نمایش داده می‌شود.'}</p>
      <hr />
      {draft.blocks.map((block, index) => {
        if (block.type === 'heading2') return <h2 key={index}>{block.text}</h2>;
        if (block.type === 'heading3') return <h3 key={index}>{block.text}</h3>;
        if (block.type === 'bulleted_list')
          return (
            <ul key={index}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{item}</li>
              ))}
            </ul>
          );
        if (block.type === 'quote') return <blockquote key={index}>{block.text}</blockquote>;
        if (block.type === 'callout')
          return (
            <aside className="panel-card" key={index}>
              {block.text}
            </aside>
          );
        return <p key={index}>{block.text}</p>;
      })}
    </section>
  );
}

function ArticleEditor({
  id,
  creating,
  capabilities,
}: {
  id?: string;
  creating: boolean;
  capabilities: string[];
}) {
  const navigate = useNavigate();
  const canEdit = capabilities.includes('content.edit');
  const canPublish = capabilities.includes('content.publish');
  const canUpload = capabilities.includes('media.upload');
  const [article, setArticle] = useState<Article>();
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [authors, setAuthors] = useState<S['ContentAuthorItem'][]>();
  const [categories, setCategories] = useState<S['ContentTaxonomyItem'][]>();
  const [tags, setTags] = useState<S['ContentTaxonomyItem'][]>();
  const [featuredFile, setFeaturedFile] = useState<File>();
  const [ogFile, setOgFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState(false);

  async function refresh() {
    const [authorPage, categoryPage, tagPage, loaded] = await Promise.all([
      api.call('admin.content.author.list'),
      api.call('admin.content.category.list'),
      api.call('admin.content.tag.list'),
      creating
        ? Promise.resolve(undefined)
        : api.call('admin.content.article.get', { params: { id: id! } }),
    ]);
    setAuthors(authorPage.items);
    setCategories(categoryPage.items);
    setTags(tagPage.items);
    if (loaded) {
      setArticle(loaded);
      setDraft(fromArticle(loaded));
    }
  }

  useEffect(() => {
    void refresh().catch((error) => setMessage(errorMessage(error)));
  }, [id, creating]);

  const activeAuthors = useMemo(() => authors?.filter((item) => item.active) ?? [], [authors]);
  const activeCategories = useMemo(
    () => categories?.filter((item) => item.active) ?? [],
    [categories],
  );
  const activeTags = useMemo(() => tags?.filter((item) => item.active) ?? [], [tags]);

  if (!authors || !categories || !tags || (!creating && !article))
    return <p role={message ? 'alert' : 'status'}>{message || 'در حال دریافت مطلب…'}</p>;

  const disabled = !canEdit || busy || article?.status === 'archived';

  async function save() {
    setBusy(true);
    setMessage('');
    try {
      let featuredMediaAssetId = draft.featuredMediaAssetId;
      let ogMediaAssetId = draft.ogMediaAssetId;
      if (featuredFile) featuredMediaAssetId = await uploadReadyMedia(featuredFile);
      if (ogFile) ogMediaAssetId = await uploadReadyMedia(ogFile);
      const body: S['ArticleWrite'] = {
        title: draft.title.trim(),
        slug: draft.slug.trim(),
        excerpt: draft.excerpt.trim(),
        blocks: draft.blocks,
        featured: draft.featured,
        featuredMediaAssetId,
        authorId: draft.authorId,
        reviewerId: draft.reviewerId,
        categoryIds: draft.categoryIds,
        tagIds: draft.tagIds,
        seoTitle: draft.seoTitle.trim() || null,
        seoDescription: draft.seoDescription.trim() || null,
        canonicalUrl: draft.canonicalUrl.trim() || null,
        robotsIndex: draft.robotsIndex,
        robotsFollow: draft.robotsFollow,
        ogTitle: draft.ogTitle.trim() || null,
        ogDescription: draft.ogDescription.trim() || null,
        ogMediaAssetId,
        lastReviewedAt: draft.lastReviewedAt,
        reason: creating ? 'ایجاد مطلب در CMS' : 'ویرایش مطلب در CMS',
      };
      const saved = creating
        ? await api.call('admin.content.article.create', { body })
        : await api.call('admin.content.article.update', {
            params: { id: article!.id },
            version: article!.version,
            body,
          });
      setArticle(saved);
      setDraft(fromArticle(saved));
      setFeaturedFile(undefined);
      setOgFile(undefined);
      setMessage('تغییرات مطلب ذخیره شد.');
      if (creating) await navigate('/content/articles/' + saved.id, { replace: true });
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">محتوا / خواندنی‌ها</p>
          <h1>{creating ? 'ایجاد مطلب' : draft.title || 'ویرایش مطلب'}</h1>
          <p>محتوا، SEO، نویسنده، بازبین و وضعیت انتشار را از همین صفحه مدیریت کنید.</p>
          {article && (
            <div className="status-row">
              <StatusBadge status={article.status} />
              {article.publishedAt && <span>{formatPersianDateTime(article.publishedAt)}</span>}
              {article.scheduledAt && (
                <span>زمان‌بندی: {formatPersianDateTime(article.scheduledAt)}</span>
              )}
            </div>
          )}
        </div>
        <div className="inline-controls">
          <Link className="button" to="/content/articles">
            بازگشت به لیست
          </Link>
          <button className="button" type="button" onClick={() => setPreview((value) => !value)}>
            {preview ? 'بستن پیش‌نمایش' : 'پیش‌نمایش'}
          </button>
          {article?.status === 'published' && (
            <a
              className="button"
              href={'/blog/' + article.slug + '/'}
              target="_blank"
              rel="noreferrer"
            >
              مشاهده در فروشگاه
            </a>
          )}
        </div>
      </div>

      {message && <p role="alert">{message}</p>}
      {preview && <ArticlePreview draft={draft} />}

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>اطلاعات اصلی</h2>
            <p>اسلاگ بعد از انتشار هم قابل تغییر است؛ URL قبلی به تاریخچه Redirect منتقل می‌شود.</p>
          </div>
        </div>
        <div className="form-grid">
          <label>
            عنوان
            <input
              required
              maxLength={300}
              disabled={disabled}
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            />
          </label>
          <label>
            اسلاگ
            <input
              required
              dir="ltr"
              maxLength={180}
              disabled={disabled}
              value={draft.slug}
              onChange={(event) => setDraft({ ...draft, slug: event.target.value })}
            />
            <small dir="ltr">/blog/{draft.slug || '<slug>'}/</small>
          </label>
        </div>
        <label>
          خلاصه
          <textarea
            required
            maxLength={1000}
            rows={4}
            disabled={disabled}
            value={draft.excerpt}
            onChange={(event) => setDraft({ ...draft, excerpt: event.target.value })}
          />
        </label>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={draft.featured}
            disabled={disabled}
            onChange={(event) => setDraft({ ...draft, featured: event.target.checked })}
          />
          مطلب ویژه
        </label>
      </section>

      <BlockEditor
        blocks={draft.blocks}
        disabled={disabled}
        onChange={(blocks) => setDraft({ ...draft, blocks })}
      />

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>تحریریه و Taxonomy</h2>
            <p>برای انتشار، نویسنده و حداقل یک دسته‌بندی محتوایی الزامی است.</p>
          </div>
        </div>
        <div className="form-grid">
          <label>
            نویسنده
            <select
              disabled={disabled}
              value={draft.authorId ?? ''}
              onChange={(event) => setDraft({ ...draft, authorId: event.target.value || null })}
            >
              <option value="">انتخاب کنید</option>
              {activeAuthors.map((author) => (
                <option value={author.id} key={author.id}>
                  {author.name}
                  {author.credentials ? ' — ' + author.credentials : ''}
                </option>
              ))}
            </select>
          </label>
          <label>
            بازبین علمی
            <select
              disabled={disabled}
              value={draft.reviewerId ?? ''}
              onChange={(event) => setDraft({ ...draft, reviewerId: event.target.value || null })}
            >
              <option value="">بدون بازبین</option>
              {activeAuthors
                .filter((author) => author.id !== draft.authorId)
                .map((author) => (
                  <option value={author.id} key={author.id}>
                    {author.name}
                    {author.credentials ? ' — ' + author.credentials : ''}
                  </option>
                ))}
            </select>
          </label>
          <MultiChoice
            label="دسته‌بندی‌های محتوا"
            disabled={disabled}
            values={draft.categoryIds}
            options={activeCategories.map((item) => ({ id: item.id, label: item.name }))}
            onChange={(categoryIds) => setDraft({ ...draft, categoryIds })}
          />
          <MultiChoice
            label="تگ‌ها"
            disabled={disabled}
            values={draft.tagIds}
            options={activeTags.map((item) => ({ id: item.id, label: item.name }))}
            onChange={(tagIds) => setDraft({ ...draft, tagIds })}
          />
        </div>
        <JalaliDateTimeField
          name="lastReviewedAt"
          label="آخرین بازبینی علمی"
          required={false}
          disabled={disabled}
          {...(draft.lastReviewedAt ? { defaultValue: draft.lastReviewedAt } : {})}
          onValueChange={(lastReviewedAt) => {
            if (draft.reviewerId && lastReviewedAt !== draft.lastReviewedAt)
              setDraft((current) => ({ ...current, lastReviewedAt }));
          }}
        />
        {!draft.reviewerId && (
          <small>بدون بازبین علمی، تاریخ بازبینی در زمان ذخیره null باقی می‌ماند.</small>
        )}
      </section>

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>تصاویر</h2>
            <p>فایل‌ها از Media pipeline عبور می‌کنند و فقط derivative آماده ذخیره می‌شود.</p>
          </div>
        </div>
        <div className="form-grid">
          <div>
            {canUpload && !disabled && (
              <AdminFileInput
                name="featuredImage"
                label="تصویر اصلی مقاله"
                accept="image/png,image/jpeg,image/webp"
                onFile={setFeaturedFile}
              />
            )}
            <small>
              {draft.featuredMediaAssetId
                ? 'تصویر اصلی فعلی: ' + draft.featuredMediaAssetId
                : 'تصویر اصلی هنوز انتخاب نشده است.'}
            </small>
            {draft.featuredMediaAssetId && !disabled && (
              <button
                className="button"
                type="button"
                onClick={() => setDraft({ ...draft, featuredMediaAssetId: null })}
              >
                حذف ارتباط تصویر
              </button>
            )}
          </div>
          <div>
            {canUpload && !disabled && (
              <AdminFileInput
                name="ogImage"
                label="تصویر اختصاصی شبکه‌های اجتماعی"
                accept="image/png,image/jpeg,image/webp"
                onFile={setOgFile}
              />
            )}
            <small>
              {draft.ogMediaAssetId
                ? 'OG فعلی: ' + draft.ogMediaAssetId
                : 'در صورت خالی بودن، تصویر اصلی استفاده می‌شود.'}
            </small>
          </div>
        </div>
      </section>

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>SEO و Social</h2>
            <p>مقادیر خالی از عنوان و خلاصه مقاله fallback می‌گیرند.</p>
          </div>
        </div>
        <div className="form-grid">
          <label>
            Meta title
            <input
              maxLength={300}
              disabled={disabled}
              value={draft.seoTitle}
              onChange={(event) => setDraft({ ...draft, seoTitle: event.target.value })}
            />
          </label>
          <label>
            Canonical URL
            <input
              dir="ltr"
              maxLength={2048}
              disabled={disabled}
              value={draft.canonicalUrl}
              onChange={(event) => setDraft({ ...draft, canonicalUrl: event.target.value })}
            />
          </label>
        </div>
        <label>
          Meta description
          <textarea
            maxLength={500}
            rows={3}
            disabled={disabled}
            value={draft.seoDescription}
            onChange={(event) => setDraft({ ...draft, seoDescription: event.target.value })}
          />
        </label>
        <div className="form-grid">
          <label>
            OG title
            <input
              maxLength={300}
              disabled={disabled}
              value={draft.ogTitle}
              onChange={(event) => setDraft({ ...draft, ogTitle: event.target.value })}
            />
          </label>
          <label>
            OG description
            <textarea
              maxLength={500}
              rows={3}
              disabled={disabled}
              value={draft.ogDescription}
              onChange={(event) => setDraft({ ...draft, ogDescription: event.target.value })}
            />
          </label>
        </div>
        <div className="inline-controls">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={draft.robotsIndex}
              disabled={disabled}
              onChange={(event) => setDraft({ ...draft, robotsIndex: event.target.checked })}
            />
            index
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={draft.robotsFollow}
              disabled={disabled}
              onChange={(event) => setDraft({ ...draft, robotsFollow: event.target.checked })}
            />
            follow
          </label>
        </div>
        <div className="panel-card">
          <small>پیش‌نمایش نتیجه جست‌وجو</small>
          <h3>{draft.seoTitle || draft.title || 'عنوان مطلب'}</h3>
          <p dir="ltr">daromarket.com/blog/{draft.slug || 'slug'}/</p>
          <p>{draft.seoDescription || draft.excerpt || 'توضیحات متا'}</p>
        </div>
      </section>

      {canEdit && article?.status !== 'archived' && (
        <div className="sticky-actions">
          <button
            className="button button--primary"
            type="button"
            disabled={busy}
            onClick={() => void save()}
          >
            {busy ? 'در حال ذخیره…' : creating ? 'ایجاد پیش‌نویس' : 'ذخیره تغییرات'}
          </button>
        </div>
      )}

      {article && canPublish && article.status !== 'archived' && (
        <section className="panel-card">
          <div className="panel-card__heading">
            <div>
              <h2>انتشار</h2>
              <p>برای انتشار فوری تاریخ را خالی بگذارید؛ برای زمان‌بندی تاریخ آینده انتخاب کنید.</p>
            </div>
          </div>
          <form
            className="form-grid"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const raw = data.get('publishAt');
              const publishAt = typeof raw === 'string' && raw ? raw : null;
              setBusy(true);
              setMessage('');
              void api
                .call('admin.content.article.publish', {
                  params: { id: article.id },
                  version: article.version,
                  body: {
                    publishAt,
                    reason: publishAt ? 'زمان‌بندی انتشار مقاله' : 'انتشار مقاله',
                  },
                })
                .then((updated) => {
                  setArticle(updated);
                  setDraft(fromArticle(updated));
                  setMessage(
                    updated.status === 'scheduled' ? 'انتشار زمان‌بندی شد.' : 'مطلب منتشر شد.',
                  );
                })
                .catch((error) => setMessage(errorMessage(error)))
                .finally(() => setBusy(false));
            }}
          >
            <JalaliDateTimeField name="publishAt" label="زمان انتشار" required={false} />
            <button className="button button--primary" type="submit" disabled={busy}>
              انتشار / زمان‌بندی
            </button>
          </form>
        </section>
      )}

      {article && canPublish && article.status !== 'archived' && (
        <section className="panel-card">
          <button
            className="button button--danger-outline"
            type="button"
            disabled={busy}
            onClick={() => {
              if (!window.confirm('این مطلب آرشیو شود؟')) return;
              setBusy(true);
              void api
                .call('admin.content.article.archive', {
                  params: { id: article.id },
                  version: article.version,
                  body: { reason: 'آرشیو مطلب از CMS' },
                })
                .then((updated) => {
                  setArticle(updated);
                  setDraft(fromArticle(updated));
                  setMessage('مطلب آرشیو شد.');
                })
                .catch((error) => setMessage(errorMessage(error)))
                .finally(() => setBusy(false));
            }}
          >
            آرشیو مطلب
          </button>
        </section>
      )}
    </>
  );
}

export function ArticlesAdmin({
  articleId,
  creating = false,
  capabilities,
}: {
  articleId?: string;
  creating?: boolean;
  capabilities: string[];
}) {
  if (creating || articleId)
    return (
      <ArticleEditor
        {...(articleId ? { id: articleId } : {})}
        creating={creating}
        capabilities={capabilities}
      />
    );
  return <ArticleList capabilities={capabilities} />;
}
