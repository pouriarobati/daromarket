import { useEffect, useState } from 'react';
import { HomeContentPreview } from './HomeContentPreview.js';
import type { components } from '@daromarket/api-client';
import {
  HOMEPAGE_COMPOSITION_POLICY,
  homepageCompositionExcess,
  homepageCompositionUsage,
  homepagePublicationWarnings,
} from './homeCompositionPolicy.js';
import { api } from '../api.js';
import { formText } from '../form.js';
import { JalaliDateTimeField } from '../date/JalaliDateTimeField.js';
import { formatPersianDateTime } from '../date/persian.js';
import {
  allBannerLists,
  allBanners,
  allBrands,
  allCategories,
  allCollections,
  allLandings,
} from './data.js';
import { errorMessage, StatusBadge } from './AdminUi.js';
import { move, moveTo } from '../reorder.js';

type S = components['schemas'];
type SectionType = S['HomeSectionWrite']['sectionType'];
type ReadingsSource = NonNullable<S['HomeSectionAdmin']['readingsSource']>;

const sectionLabels: Record<SectionType, string> = {
  mega_banner: 'مگابنر',
  banner: 'بنر',
  banner_list: 'بنر لیست',
  product_collection: 'پروداکت کالکشن',
  landing_row: 'لندینگ رو',
  category_row: 'ردیف کتگوری',
  brand_row: 'ردیف برند',
  readings: 'خواندنی‌ها',
};

function emptySection(sectionType: SectionType): S['HomeSectionWrite'] {
  return {
    sectionType,
    title: null,
    enabled: true,
    maxItems: null,
    productCollectionId: null,
    bannerListId: null,
    bannerIds: [],
    landingIds: [],
    brandIds: [],
    categoryIds: [],
    readingsSource: sectionType === 'readings' ? 'latest' : null,
    readingArticleIds: [],
    readingCategoryId: null,
    readingTagId: null,
  };
}

function MultiSelect({
  value,
  options,
  onChange,
  disabled,
}: {
  value: string[];
  options: Array<{ id: string; label: string }>;
  onChange: (value: string[]) => void;
  disabled?: boolean;
}) {
  return (
    <select
      multiple
      value={value}
      disabled={disabled}
      onChange={(event) =>
        onChange(Array.from(event.currentTarget.selectedOptions, (option) => option.value))
      }
    >
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

type Resources = {
  collections: S['ProductCollectionAdmin'][];
  banners: S['MerchandisingBannerAdmin'][];
  bannerLists: S['MerchandisingBannerListAdmin'][];
  landings: S['MerchandisingLandingListItem'][];
  brands: S['BrandAdmin'][];
  categories: S['CategoryAdmin'][];
  contentArticles: S['AdminArticleListItem'][];
  contentCategories: S['ContentTaxonomyItem'][];
  contentTags: S['ContentTaxonomyItem'][];
};

function writableSections(value: S['HomeTemplateAdmin']): S['HomeSectionWrite'][] {
  return value.sections.map((section) => ({
    sectionType: section.sectionType,
    displayStyle: section.displayStyle ?? 'default',
    title: section.title,
    enabled: section.enabled,
    maxItems: section.maxItems,
    productCollectionId: section.productCollectionId,
    bannerListId: section.bannerListId,
    bannerIds: section.bannerIds,
    landingIds: section.landingIds,
    brandIds: section.brandIds,
    categoryIds: section.categoryIds,
    readingsSource: section.readingsSource,
    readingArticleIds: section.readingArticleIds,
    readingCategoryId: section.readingCategoryId,
    readingTagId: section.readingTagId,
  }));
}

export function HomeTemplateEditor({ capabilities }: { capabilities: string[] }) {
  const [template, setTemplate] = useState<S['HomeTemplateAdmin']>();
  const [sections, setSections] = useState<S['HomeSectionWrite'][]>([]);
  const [resources, setResources] = useState<Resources>();
  const [newType, setNewType] = useState<SectionType>('product_collection');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [preview, setPreview] = useState<S['HomeTemplatePreview']>();
  const [history, setHistory] = useState<S['HomeTemplateRevisionSummary'][]>();
  const [showSchedule, setShowSchedule] = useState(false);
  const canEditCapability = capabilities.includes('content.edit');
  const canPublish = capabilities.includes('content.publish');

  async function refresh() {
    const [
      value,
      collections,
      banners,
      bannerLists,
      landings,
      brands,
      categories,
      contentArticles,
      contentCategories,
      contentTags,
    ] = await Promise.all([
      api.call('admin.homeTemplate.get'),
      allCollections(),
      allBanners(),
      allBannerLists(),
      allLandings(),
      allBrands(),
      allCategories(),
      api.call('admin.content.article.list', { query: { limit: 100 } }),
      api.call('admin.content.category.list'),
      api.call('admin.content.tag.list'),
    ]);
    setTemplate(value);
    setSections(writableSections(value));
    setResources({
      collections,
      banners,
      bannerLists,
      landings,
      brands,
      categories,
      contentArticles: contentArticles.items,
      contentCategories: contentCategories.items,
      contentTags: contentTags.items,
    });
    setDirty(false);
  }

  useEffect(() => {
    void refresh().catch((error) => setMessage(errorMessage(error)));
  }, []);

  function replaceSections(next: S['HomeSectionWrite'][]) {
    setSections(next);
    setDirty(true);
  }

  function patch(index: number, value: Partial<S['HomeSectionWrite']>) {
    replaceSections(
      sections.map((section, position) =>
        position === index ? { ...section, ...value } : section,
      ),
    );
  }

  if (!template || !resources)
    return <p role={message ? 'alert' : 'status'}>{message || 'در حال دریافت تمپلیت هوم…'}</p>;

  const publicationLocked = Boolean(template.scheduledPublication);
  const canEdit = canEditCapability && !publicationLocked;
  const activeCollections = resources.collections.filter((item) => item.status === 'active');
  const activeBanners = resources.banners.filter((item) => item.status === 'active');
  const activeBannerLists = resources.bannerLists.filter((item) => item.status === 'active');
  const activeLandings = resources.landings.filter((item) => item.status === 'active');
  const activeBrands = resources.brands.filter((item) => item.status === 'active');
  const activeCategories = resources.categories.filter((item) => item.status === 'active');
  const availableArticles = resources.contentArticles.filter((item) => item.status !== 'archived');
  const activeContentCategories = resources.contentCategories.filter((item) => item.active);
  const activeContentTags = resources.contentTags.filter((item) => item.active);
  const compositionUsage = homepageCompositionUsage(
    sections
      .filter((section) => section.enabled)
      .map((section) => ({
        sectionType: section.sectionType,
        maxItems: section.maxItems,
        selectedItemCount:
          section.sectionType === 'brand_row'
            ? section.brandIds.length
            : section.sectionType === 'category_row'
              ? section.categoryIds.length
              : section.sectionType === 'readings'
                ? (section.readingArticleIds ?? []).length
                : section.bannerIds.length,
      })),
  );
  const compositionExcess = homepageCompositionExcess(compositionUsage);
  const publicationWarnings = homepagePublicationWarnings(sections);
  const hasActiveSections = sections.some((section) => section.enabled);
  const compositionExcessLabel = compositionExcess
    ? {
        enabledSections: 'تعداد سکشن',
        productCards: 'کارت محصول',
        mediaItems: 'آیتم تصویری',
        navigationItems: 'آیتم کتگوری/برند',
      }[compositionExcess.budget]
    : null;

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">مدیریت صفحه اصلی / چیدمان</p>
          <h1>تمپلیت هوم‌پیج</h1>
          <p>سکشن اضافه کنید، ترتیب آن‌ها را جابه‌جا کنید و در پایان چیدمان را منتشر کنید.</p>
          <div className="status-row">
            <StatusBadge status={'draft-' + template.draftRevisionNumber} />
            <span className="status-badge status-badge--published">
              {template.publishedRevisionNumber
                ? 'نسخه منتشرشده ' + template.publishedRevisionNumber
                : 'هنوز منتشر نشده'}
            </span>
            {dirty && <span className="status-badge status-badge--draft">تغییر ذخیره‌نشده</span>}
            {template.scheduledPublication && (
              <span className="status-badge status-badge--published">
                انتشار زمان‌بندی‌شده:{' '}
                {formatPersianDateTime(template.scheduledPublication.publishAt)}
              </span>
            )}
          </div>
        </div>
      </div>

      {message && <p role="status">{message}</p>}

      <details className="home-template-budget">
        <summary>
          بررسی محدودیت‌های چیدمان
          {compositionExcess && <strong role="alert"> — محدودیت انتشار رعایت نشده است</strong>}
        </summary>
        <div className="status-row" aria-label="بودجه انتشار هوم‌پیج">
          <span className="status-badge">
            سکشن {compositionUsage.enabledSections}/{HOMEPAGE_COMPOSITION_POLICY.maxEnabledSections}
          </span>
          <span className="status-badge">
            کارت محصول {compositionUsage.productCards}/{HOMEPAGE_COMPOSITION_POLICY.maxProductCards}
          </span>
          <span className="status-badge">
            آیتم تصویری {compositionUsage.mediaItems}/{HOMEPAGE_COMPOSITION_POLICY.maxMediaItems}
          </span>
          <span className="status-badge">
            کتگوری/برند {compositionUsage.navigationItems}/
            {HOMEPAGE_COMPOSITION_POLICY.maxNavigationItems}
          </span>
          {compositionExcess && (
            <span className="status-badge status-badge--draft" role="alert">
              بودجه {compositionExcessLabel} بیش از حد مجاز است ({compositionExcess.requested}/
              {compositionExcess.maximum})
            </span>
          )}
        </div>
      </details>

      {publicationWarnings.length > 0 && (
        <section className="panel-card" aria-labelledby="home-publication-warnings">
          <h2 id="home-publication-warnings">بررسی چیدمان پیش از انتشار</h2>
          <p>
            هشدارهای زیر فقط بر اساس پیکربندی فعلی هستند. صحت و موجودی منابع در پیش‌نمایش و هنگام
            انتشار توسط API بررسی می‌شود.
          </p>
          <ul>
            {publicationWarnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </section>
      )}

      <details className="panel-card template-publishing-tools">
        <summary>پیش‌نمایش، زمان‌بندی و تاریخچه نسخه‌ها</summary>
        <div className="panel-card__heading">
          <div>
            <h2>ابزارهای انتشار</h2>
            <p>
              پیش‌نویس را قبل از انتشار بررسی کنید، نسخه‌های قبلی را برگردانید یا انتشار را
              زمان‌بندی کنید.
            </p>
          </div>
          <div className="inline-controls">
            <button
              type="button"
              className="button"
              disabled={busy || dirty}
              onClick={() => {
                if (preview) {
                  setPreview(undefined);
                  return;
                }
                setBusy(true);
                setMessage('');
                void api
                  .call('admin.homeTemplate.preview')
                  .then(setPreview)
                  .catch((error) => setMessage(errorMessage(error)))
                  .finally(() => setBusy(false));
              }}
            >
              {preview ? 'بستن پیش‌نمایش' : 'پیش‌نمایش پیش‌نویس'}
            </button>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => {
                if (history) {
                  setHistory(undefined);
                  return;
                }
                setBusy(true);
                setMessage('');
                void api
                  .call('admin.homeTemplate.history')
                  .then((value) => setHistory(value.items))
                  .catch((error) => setMessage(errorMessage(error)))
                  .finally(() => setBusy(false));
              }}
            >
              {history ? 'بستن تاریخچه' : 'تاریخچه نسخه‌ها'}
            </button>
            {canPublish && !template.scheduledPublication && (
              <button
                type="button"
                className="button"
                disabled={busy || dirty || !hasActiveSections || Boolean(compositionExcess)}
                title={compositionExcess ? 'بودجه انتشار هوم‌پیج بیش از حد مجاز است.' : undefined}
                onClick={() => setShowSchedule((value) => !value)}
              >
                زمان‌بندی انتشار
              </button>
            )}
          </div>
        </div>

        {publicationLocked && template.scheduledPublication && (
          <div className="empty-state">
            <b>پیش‌نویس برای انتشار زمان‌بندی‌شده قفل است.</b>
            <span>
              نسخه {template.scheduledPublication.revisionNumber} در{' '}
              {formatPersianDateTime(template.scheduledPublication.publishAt)} منتشر می‌شود.
            </span>
            {canPublish && (
              <button
                type="button"
                className="button button--danger-outline"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  setMessage('');
                  void api
                    .call('admin.homeTemplate.schedule.cancel', {
                      version: template.version,
                      body: {
                        scheduleId: template.scheduledPublication!.id,
                        reason: 'لغو انتشار زمان‌بندی‌شده از پنل ادمین',
                      },
                    })
                    .then((updated) => {
                      setTemplate(updated);
                      setSections(writableSections(updated));
                      setMessage('انتشار زمان‌بندی‌شده لغو شد.');
                    })
                    .catch((error) => setMessage(errorMessage(error)))
                    .finally(() => setBusy(false));
                }}
              >
                لغو زمان‌بندی
              </button>
            )}
          </div>
        )}

        {showSchedule && canPublish && !template.scheduledPublication && (
          <form
            className="form-grid"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const publishAt = formText(form, 'publishAt');
              const reason = formText(form, 'reason');
              setBusy(true);
              setMessage('');
              void api
                .call('admin.homeTemplate.schedule', {
                  version: template.version,
                  body: { publishAt, reason },
                })
                .then((updated) => {
                  setTemplate(updated);
                  setSections(writableSections(updated));
                  setShowSchedule(false);
                  setMessage('انتشار صفحه اصلی زمان‌بندی شد.');
                })
                .catch((error) => setMessage(errorMessage(error)))
                .finally(() => setBusy(false));
            }}
          >
            <JalaliDateTimeField name="publishAt" label="زمان انتشار" />
            <label>
              دلیل انتشار
              <input
                name="reason"
                required
                maxLength={1000}
                defaultValue="انتشار زمان‌بندی‌شده صفحه اصلی"
              />
            </label>
            <button className="button button--primary" type="submit" disabled={busy}>
              ثبت زمان‌بندی
            </button>
          </form>
        )}

        {preview && (
          <div className="template-sections">
            {preview.presentation && <HomeContentPreview home={preview.presentation} />}
            {preview.presentationError && (
              <p role="alert">
                بعضی منابع پیش‌نمایش قابل نمایش نیستند؛ وضعیت منابع، تصاویر و مقصدها را بررسی کنید.
              </p>
            )}
            <div className="status-row">
              <StatusBadge status={'revision-' + preview.revisionNumber} />
              <span className="status-badge status-badge--draft">{preview.state}</span>
            </div>
            {preview.sections.map((section) => (
              <article className="template-section-card" key={section.id}>
                <header>
                  <span className="template-section-card__index">{section.position + 1}</span>
                  <div>
                    <b>{sectionLabels[section.sectionType]}</b>
                    <small>{section.title ?? 'بدون عنوان'}</small>
                  </div>
                </header>
                <p>
                  {section.enabled ? 'فعال' : 'غیرفعال'} ·{' '}
                  {section.productCollectionId
                    ? 'پروداکت کالکشن'
                    : section.bannerListId
                      ? 'بنر لیست'
                      : section.bannerIds.length
                        ? section.bannerIds.length + ' بنر'
                        : section.landingIds.length
                          ? section.landingIds.length + ' لندینگ'
                          : section.brandIds.length
                            ? section.brandIds.length + ' برند'
                            : section.categoryIds.length
                              ? section.categoryIds.length + ' کتگوری'
                              : section.sectionType === 'readings'
                                ? section.readingsSource === 'manual'
                                  ? (section.readingArticleIds ?? []).length + ' مقاله'
                                  : 'منبع: ' + (section.readingsSource ?? 'نامشخص')
                                : 'بدون مرجع صریح'}
                </p>
              </article>
            ))}
          </div>
        )}

        {history && (
          <div className="template-sections">
            {history.map((revision) => (
              <article className="template-section-card" key={revision.revisionNumber}>
                <header>
                  <div>
                    <b>نسخه {revision.revisionNumber}</b>
                    <small>
                      {revision.state} · {formatPersianDateTime(revision.createdAt)}
                    </small>
                  </div>
                  <div className="template-section-card__actions">
                    <button
                      type="button"
                      className="button"
                      disabled={busy}
                      onClick={() => {
                        setBusy(true);
                        setMessage('');
                        void api
                          .call('admin.homeTemplate.preview', {
                            query: { revisionNumber: revision.revisionNumber },
                          })
                          .then(setPreview)
                          .catch((error) => setMessage(errorMessage(error)))
                          .finally(() => setBusy(false));
                      }}
                    >
                      پیش‌نمایش
                    </button>
                    {canEdit && !revision.isCurrentDraft && (
                      <button
                        type="button"
                        className="button"
                        disabled={busy}
                        onClick={() => {
                          setBusy(true);
                          setMessage('');
                          void api
                            .call('admin.homeTemplate.rollback', {
                              version: template.version,
                              body: {
                                revisionNumber: revision.revisionNumber,
                                reason: 'بازگردانی نسخه از تاریخچه صفحه اصلی',
                              },
                            })
                            .then((updated) => {
                              setTemplate(updated);
                              setSections(writableSections(updated));
                              setDirty(false);
                              setPreview(undefined);
                              setHistory(undefined);
                              setMessage('نسخه انتخاب‌شده به پیش‌نویس بازگردانده شد.');
                            })
                            .catch((error) => setMessage(errorMessage(error)))
                            .finally(() => setBusy(false));
                        }}
                      >
                        بازگردانی به پیش‌نویس
                      </button>
                    )}
                  </div>
                </header>
              </article>
            ))}
          </div>
        )}
      </details>

      {canEdit && (
        <section className="panel-card template-add">
          <div className="panel-card__heading">
            <div>
              <h2>افزودن سکشن</h2>
              <p>نوع سکشن را انتخاب کنید؛ سپس محتوای مرتبط با همان سکشن را مشخص کنید.</p>
            </div>
          </div>
          <div className="inline-controls">
            <select
              value={newType}
              onChange={(event) => setNewType(event.target.value as SectionType)}
            >
              {Object.entries(sectionLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="button button--primary"
              onClick={() => replaceSections([...sections, emptySection(newType)])}
            >
              + افزودن سکشن
            </button>
          </div>
        </section>
      )}

      <div className="template-sections">
        {sections.map((section, index) => (
          <section
            className={
              dragIndex === index ? 'template-section-card is-dragging' : 'template-section-card'
            }
            key={index}
            draggable={canEdit}
            onDragStart={() => setDragIndex(index)}
            onDragEnd={() => setDragIndex(null)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              if (dragIndex !== null) replaceSections(moveTo(sections, dragIndex, index));
              setDragIndex(null);
            }}
          >
            <header>
              <span className="template-section-card__index">{index + 1}</span>
              <div>
                <b>{sectionLabels[section.sectionType]}</b>
                <small>
                  {section.enabled ? 'فعال' : 'غیرفعال'}
                  {section.title ? ' · ' + section.title : ''}
                  {section.productCollectionId
                    ? ' · ' +
                      (activeCollections.find((item) => item.id === section.productCollectionId)
                        ?.adminName ?? 'کالکشن انتخاب‌شده')
                    : section.bannerListId
                      ? ' · ' +
                        (activeBannerLists.find((item) => item.id === section.bannerListId)
                          ?.adminName ?? 'بنر لیست انتخاب‌شده')
                      : null}
                </small>
              </div>
              {canEdit && (
                <div className="template-section-card__actions">
                  <button
                    type="button"
                    aria-label={`انتقال بخش ${(index + 1).toLocaleString('fa-IR')} (${sectionLabels[section.sectionType]}) به بالا`}
                    disabled={index === 0}
                    onClick={() => replaceSections(move(sections, index, -1))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`انتقال بخش ${(index + 1).toLocaleString('fa-IR')} (${sectionLabels[section.sectionType]}) به پایین`}
                    disabled={index === sections.length - 1}
                    onClick={() => replaceSections(move(sections, index, 1))}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      replaceSections([
                        ...sections.slice(0, index + 1),
                        {
                          ...section,
                          bannerIds: [...section.bannerIds],
                          bannerListId: section.bannerListId,
                          landingIds: [...section.landingIds],
                          brandIds: [...section.brandIds],
                          categoryIds: [...section.categoryIds],
                          readingArticleIds: [...(section.readingArticleIds ?? [])],
                        },
                        ...sections.slice(index + 1),
                      ])
                    }
                  >
                    تکثیر
                  </button>
                  <button
                    type="button"
                    className="button--danger-outline"
                    aria-label={`حذف بخش ${(index + 1).toLocaleString('fa-IR')} (${sectionLabels[section.sectionType]})`}
                    onClick={() =>
                      replaceSections(sections.filter((_, position) => position !== index))
                    }
                  >
                    حذف
                  </button>
                </div>
              )}
            </header>

            <details className="template-section-card__editor">
              <summary>ویرایش محتوا و تنظیمات</summary>
              <div className="template-section-card__body">
                <div className="form-grid">
                  <label>
                    عنوان سکشن (اختیاری)
                    <input
                      value={section.title ?? ''}
                      disabled={!canEdit}
                      onChange={(event) => patch(index, { title: event.target.value || null })}
                    />
                  </label>
                  {['category_row', 'brand_row'].includes(section.sectionType) && (
                    <label>
                      شیوه نمایش
                      <select
                        value={section.displayStyle ?? 'default'}
                        disabled={!canEdit}
                        onChange={(event) =>
                          patch(index, {
                            displayStyle: event.target.value as NonNullable<
                              S['HomeSectionWrite']['displayStyle']
                            >,
                          })
                        }
                      >
                        <option value="default">کارت‌های معمولی</option>
                        <option value="circle_rail">ردیف دایره‌ای با اسکرول</option>
                        <option value="goal_grid">طبق هدفت خرید کن — شبکه دو ستونه</option>
                      </select>
                    </label>
                  )}
                  <label>
                    حداکثر آیتم
                    <input
                      type="number"
                      min={1}
                      max={HOMEPAGE_COMPOSITION_POLICY.sections[section.sectionType].maxItems}
                      placeholder={String(
                        HOMEPAGE_COMPOSITION_POLICY.sections[section.sectionType].defaultItems,
                      )}
                      value={section.maxItems ?? ''}
                      disabled={!canEdit}
                      onChange={(event) =>
                        patch(index, {
                          maxItems: event.target.value ? Number(event.target.value) : null,
                        })
                      }
                    />
                    <small>
                      پیش‌فرض{' '}
                      {HOMEPAGE_COMPOSITION_POLICY.sections[section.sectionType].defaultItems}،
                      حداکثر {HOMEPAGE_COMPOSITION_POLICY.sections[section.sectionType].maxItems}
                    </small>
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={section.enabled}
                      disabled={!canEdit}
                      onChange={(event) => patch(index, { enabled: event.target.checked })}
                    />
                    فعال
                  </label>
                </div>

                {section.sectionType === 'banner' && (
                  <label>
                    بنر
                    <select
                      disabled={!canEdit}
                      value={section.bannerIds[0] ?? ''}
                      onChange={(event) =>
                        patch(index, { bannerIds: event.target.value ? [event.target.value] : [] })
                      }
                    >
                      <option value="">انتخاب کنید</option>
                      {activeBanners.map((banner) => (
                        <option key={banner.id} value={banner.id}>
                          {banner.adminName}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {section.sectionType === 'mega_banner' && (
                  <div className="source-picker">
                    <label>
                      افزودن اسلاید به بنر اصلی
                      <select
                        disabled={
                          !canEdit ||
                          section.bannerIds.length >=
                            HOMEPAGE_COMPOSITION_POLICY.sections.mega_banner.maxItems
                        }
                        value=""
                        onChange={(event) => {
                          const bannerId = event.target.value;
                          if (bannerId && !section.bannerIds.includes(bannerId))
                            patch(index, { bannerIds: [...section.bannerIds, bannerId] });
                        }}
                      >
                        <option value="">انتخاب کنید</option>
                        {activeBanners
                          .filter((banner) => !section.bannerIds.includes(banner.id))
                          .map((banner) => (
                            <option key={banner.id} value={banner.id}>
                              {banner.adminName}
                            </option>
                          ))}
                      </select>
                    </label>
                    <div className="selection-list">
                      {section.bannerIds.map((bannerId, bannerIndex) => (
                        <div className="selection-list__item" key={bannerId}>
                          <span>
                            {activeBanners.find((item) => item.id === bannerId)?.adminName ??
                              bannerId}
                          </span>
                          <div>
                            <button
                              type="button"
                              aria-label={`انتقال «${activeBanners.find((item) => item.id === bannerId)?.adminName ?? bannerId}» به بالا`}
                              disabled={!canEdit || bannerIndex === 0}
                              onClick={() =>
                                patch(index, {
                                  bannerIds: move(section.bannerIds, bannerIndex, -1),
                                })
                              }
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              aria-label={`انتقال «${activeBanners.find((item) => item.id === bannerId)?.adminName ?? bannerId}» به پایین`}
                              disabled={!canEdit || bannerIndex === section.bannerIds.length - 1}
                              onClick={() =>
                                patch(index, { bannerIds: move(section.bannerIds, bannerIndex, 1) })
                              }
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              aria-label={`حذف «${activeBanners.find((item) => item.id === bannerId)?.adminName ?? bannerId}»`}
                              disabled={!canEdit}
                              onClick={() =>
                                patch(index, {
                                  bannerIds: section.bannerIds.filter(
                                    (value) => value !== bannerId,
                                  ),
                                })
                              }
                            >
                              حذف
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <small>اسلایدها به همین ترتیب در فروشگاه نمایش داده می‌شوند.</small>
                  </div>
                )}

                {section.sectionType === 'banner_list' && (
                  <label>
                    بنر لیست
                    <select
                      disabled={!canEdit}
                      value={section.bannerListId ?? ''}
                      onChange={(event) =>
                        patch(index, { bannerListId: event.target.value || null })
                      }
                    >
                      <option value="">انتخاب کنید</option>
                      {activeBannerLists.map((list) => (
                        <option key={list.id} value={list.id}>
                          {list.adminName}
                          {list.displayName ? ' — ' + list.displayName : ''}
                        </option>
                      ))}
                    </select>
                    <small>ترتیب بنرها داخل بخش مستقل «بنر لیست‌ها» مدیریت می‌شود.</small>
                  </label>
                )}

                {section.sectionType === 'product_collection' && (
                  <label>
                    پروداکت کالکشن
                    <select
                      disabled={!canEdit}
                      value={section.productCollectionId ?? ''}
                      onChange={(event) =>
                        patch(index, { productCollectionId: event.target.value || null })
                      }
                    >
                      <option value="">انتخاب کنید</option>
                      {activeCollections.map((collection) => (
                        <option key={collection.id} value={collection.id}>
                          {collection.adminName}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {section.sectionType === 'landing_row' && (
                  <div className="source-picker">
                    <label>
                      افزودن لندینگ
                      <select
                        disabled={!canEdit}
                        value=""
                        onChange={(event) => {
                          const landingId = event.target.value;
                          if (landingId && !section.landingIds.includes(landingId))
                            patch(index, { landingIds: [...section.landingIds, landingId] });
                        }}
                      >
                        <option value="">انتخاب کنید</option>
                        {activeLandings
                          .filter((landing) => !section.landingIds.includes(landing.id))
                          .map((landing) => (
                            <option key={landing.id} value={landing.id}>
                              {landing.adminName}
                            </option>
                          ))}
                      </select>
                    </label>
                    <div className="selection-list">
                      {section.landingIds.map((landingId, landingIndex) => {
                        const landing = activeLandings.find((item) => item.id === landingId);
                        return (
                          <div className="selection-list__item" key={landingId}>
                            <span>{landing?.adminName ?? landingId}</span>
                            <div>
                              <button
                                type="button"
                                aria-label={`انتقال «${landing?.adminName ?? landingId}» به بالا`}
                                disabled={!canEdit || landingIndex === 0}
                                onClick={() =>
                                  patch(index, {
                                    landingIds: move(section.landingIds, landingIndex, -1),
                                  })
                                }
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                aria-label={`انتقال «${landing?.adminName ?? landingId}» به پایین`}
                                disabled={
                                  !canEdit || landingIndex === section.landingIds.length - 1
                                }
                                onClick={() =>
                                  patch(index, {
                                    landingIds: move(section.landingIds, landingIndex, 1),
                                  })
                                }
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                aria-label={`حذف «${landing?.adminName ?? landingId}»`}
                                disabled={!canEdit}
                                onClick={() =>
                                  patch(index, {
                                    landingIds: section.landingIds.filter(
                                      (value) => value !== landingId,
                                    ),
                                  })
                                }
                              >
                                حذف
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {section.sectionType === 'brand_row' && (
                  <label>
                    برندها
                    <MultiSelect
                      disabled={!canEdit}
                      value={section.brandIds}
                      options={activeBrands.map((brand) => ({ id: brand.id, label: brand.name }))}
                      onChange={(brandIds) => patch(index, { brandIds })}
                    />
                    <small>انتخاب خالی یعنی همه برندهای فعال.</small>
                  </label>
                )}

                {section.sectionType === 'category_row' && (
                  <label>
                    کتگوری / ساب‌کتگوری‌ها
                    <MultiSelect
                      disabled={!canEdit}
                      value={section.categoryIds}
                      options={activeCategories.map((category) => ({
                        id: category.id,
                        label: category.name,
                      }))}
                      onChange={(categoryIds) => patch(index, { categoryIds })}
                    />
                    <small>انتخاب خالی یعنی همه کتگوری‌ها و ساب‌کتگوری‌های فعال.</small>
                  </label>
                )}

                {section.sectionType === 'readings' && (
                  <div className="source-picker">
                    <label>
                      منبع خواندنی‌ها
                      <select
                        disabled={!canEdit}
                        value={section.readingsSource ?? 'latest'}
                        onChange={(event) =>
                          patch(index, {
                            readingsSource: event.target.value as ReadingsSource,
                            readingArticleIds: [],
                            readingCategoryId: null,
                            readingTagId: null,
                          })
                        }
                      >
                        <option value="latest">آخرین مطالب</option>
                        <option value="featured">مطالب ویژه</option>
                        <option value="manual">انتخاب دستی</option>
                        <option value="category">دسته‌بندی محتوایی</option>
                        <option value="tag">تگ محتوایی</option>
                      </select>
                    </label>

                    {section.readingsSource === 'manual' && (
                      <label>
                        مقالات
                        <MultiSelect
                          disabled={!canEdit}
                          value={section.readingArticleIds ?? []}
                          options={availableArticles.map((article) => ({
                            id: article.id,
                            label:
                              article.title +
                              (article.status === 'published'
                                ? ' — منتشرشده'
                                : article.status === 'scheduled'
                                  ? ' — زمان‌بندی‌شده'
                                  : ' — پیش‌نویس'),
                          }))}
                          onChange={(readingArticleIds) => patch(index, { readingArticleIds })}
                        />
                        <small>ترتیب انتخاب فعلی برای نمایش دستی حفظ می‌شود.</small>
                      </label>
                    )}

                    {section.readingsSource === 'category' && (
                      <label>
                        دسته‌بندی محتوا
                        <select
                          disabled={!canEdit}
                          value={section.readingCategoryId ?? ''}
                          onChange={(event) =>
                            patch(index, { readingCategoryId: event.target.value || null })
                          }
                        >
                          <option value="">انتخاب کنید</option>
                          {activeContentCategories.map((category) => (
                            <option key={category.id} value={category.id}>
                              {category.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {section.readingsSource === 'tag' && (
                      <label>
                        تگ محتوا
                        <select
                          disabled={!canEdit}
                          value={section.readingTagId ?? ''}
                          onChange={(event) =>
                            patch(index, { readingTagId: event.target.value || null })
                          }
                        >
                          <option value="">انتخاب کنید</option>
                          {activeContentTags.map((tag) => (
                            <option key={tag.id} value={tag.id}>
                              {tag.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    <small>
                      فقط مقالاتی که در زمان نمایش واقعاً منتشر شده باشند وارد هوم‌پیج می‌شوند.
                    </small>
                  </div>
                )}
              </div>
            </details>
          </section>
        ))}

        {!sections.length && <div className="empty-state">هنوز سکشنی در پیش‌نویس وجود ندارد.</div>}
      </div>

      <div className="sticky-actions">
        {canEdit && (
          <button
            type="button"
            className="button"
            disabled={busy || !dirty}
            onClick={() => {
              setBusy(true);
              setMessage('');
              void refresh()
                .then(() => setMessage('تغییرات ذخیره‌نشده کنار گذاشته شد.'))
                .catch((error) => setMessage(errorMessage(error)))
                .finally(() => setBusy(false));
            }}
          >
            بازگرداندن پیش‌نویس ذخیره‌شده
          </button>
        )}
        {canEdit && (
          <button
            type="button"
            className="button button--primary"
            disabled={busy || !dirty}
            onClick={() => {
              setBusy(true);
              setMessage('');
              void api
                .call('admin.homeTemplate.updateDraft', {
                  version: template.version,
                  body: {
                    sections,
                    reason: 'Homepage draft composition changed',
                  },
                })
                .then((updated) => {
                  setTemplate(updated);
                  setSections(writableSections(updated));
                  setDirty(false);
                  setMessage('پیش‌نویس ذخیره شد.');
                })
                .catch((error) => setMessage(errorMessage(error)))
                .finally(() => setBusy(false));
            }}
          >
            ذخیره پیش‌نویس
          </button>
        )}

        {canPublish && (
          <button
            type="button"
            className="button"
            disabled={
              busy || dirty || !hasActiveSections || publicationLocked || Boolean(compositionExcess)
            }
            title={
              dirty
                ? 'ابتدا پیش‌نویس را ذخیره کنید.'
                : !hasActiveSections
                  ? 'حداقل یک سکشن فعال برای صفحه اصلی لازم است.'
                  : compositionExcess
                    ? 'بودجه انتشار هوم‌پیج بیش از حد مجاز است.'
                    : publicationLocked
                      ? 'ابتدا انتشار زمان‌بندی‌شده را لغو کنید.'
                      : undefined
            }
            onClick={() => {
              setBusy(true);
              setMessage('');
              void api
                .call('admin.homeTemplate.publish', {
                  version: template.version,
                  body: { reason: 'Homepage template approved for publication' },
                })
                .then((updated) => {
                  setTemplate(updated);
                  setSections(writableSections(updated));
                  setDirty(false);
                  setMessage('نسخه جدید صفحه اصلی منتشر شد و پیش‌نویس بعدی ساخته شد.');
                })
                .catch((error) => setMessage(errorMessage(error)))
                .finally(() => setBusy(false));
            }}
          >
            انتشار چیدمان
          </button>
        )}
      </div>
    </>
  );
}
