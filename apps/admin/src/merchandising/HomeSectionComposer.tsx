import { useState } from 'react';
import type { ChangeEvent } from 'react';
import type { components } from '@daromarket/api-client';
import { HOMEPAGE_COMPOSITION_POLICY } from './homeCompositionPolicy.js';
import {
  emptyHomeSection,
  filterHomeResourceOptions,
  homeResourceOptions,
  homeSectionLabels,
  homeSectionReady,
  preparedHomeSection,
  type HomeComposerResources,
  type HomeResourceOption,
  type HomeSectionType,
  type HomeSectionWrite,
} from './homeTemplateComposerModel.js';

type S = components['schemas'];
type ReadingsSource = NonNullable<S['HomeSectionAdmin']['readingsSource']>;

export function HomeSectionComposer({
  resources,
  disabled,
  onAdd,
}: {
  resources: HomeComposerResources;
  disabled: boolean;
  onAdd: (section: HomeSectionWrite) => void;
}) {
  const [candidate, setCandidate] = useState<HomeSectionWrite>(() =>
    emptyHomeSection('product_collection'),
  );
  const [query, setQuery] = useState('');
  const [formMessage, setFormMessage] = useState('');

  function patch(value: Partial<HomeSectionWrite>) {
    setCandidate((current) => ({ ...current, ...value }));
    setFormMessage('');
  }

  function resetType(sectionType: HomeSectionType) {
    setCandidate(emptyHomeSection(sectionType));
    setQuery('');
    setFormMessage('');
  }

  const options = homeResourceOptions(candidate.sectionType, resources);
  const multi =
    candidate.sectionType === 'mega_banner' ||
    candidate.sectionType === 'brand_row' ||
    candidate.sectionType === 'category_row';
  const selectedIds =
    candidate.sectionType === 'mega_banner'
      ? candidate.bannerIds
      : candidate.sectionType === 'brand_row'
        ? candidate.brandIds
        : candidate.sectionType === 'category_row'
          ? candidate.categoryIds
          : [];
  const selectionLimit =
    candidate.sectionType === 'mega_banner'
      ? HOMEPAGE_COMPOSITION_POLICY.sections.mega_banner.maxItems
      : candidate.sectionType === 'brand_row'
        ? HOMEPAGE_COMPOSITION_POLICY.sections.brand_row.maxItems
        : candidate.sectionType === 'category_row'
          ? HOMEPAGE_COMPOSITION_POLICY.sections.category_row.maxItems
          : 0;
  const singleId =
    candidate.sectionType === 'banner'
      ? (candidate.bannerIds[0] ?? '')
      : candidate.sectionType === 'landing_row'
        ? (candidate.landingIds[0] ?? '')
        : candidate.sectionType === 'banner_list'
          ? (candidate.bannerListId ?? '')
          : candidate.sectionType === 'product_collection'
            ? (candidate.productCollectionId ?? '')
            : '';
  const visibleOptions = filterHomeResourceOptions(options, query, [...selectedIds, singleId]);
  const availableOptions = multi
    ? visibleOptions.filter((item) => !selectedIds.includes(item.id))
    : visibleOptions;
  const isReadings = candidate.sectionType === 'readings';
  const articleOptions = resources.contentArticles
    .filter((item) => item.status === 'published')
    .map((item) => ({ id: item.id, label: item.title }));
  const selectedArticles = candidate.readingArticleIds ?? [];
  const visibleArticles = filterHomeResourceOptions(articleOptions, query).filter(
    (item) => !selectedArticles.includes(item.id),
  );

  function onSingleSelect(value: string) {
    switch (candidate.sectionType) {
      case 'banner':
        patch({ bannerIds: value ? [value] : [] });
        break;
      case 'banner_list':
        patch({ bannerListId: value || null });
        break;
      case 'product_collection':
        patch({ productCollectionId: value || null });
        break;
      case 'landing_row':
        patch({ landingIds: value ? [value] : [] });
        break;
    }
  }

  function onMultiSelect(id: string) {
    if (!id || selectedIds.includes(id)) return;
    if (candidate.sectionType === 'mega_banner') {
      if (selectedIds.length < HOMEPAGE_COMPOSITION_POLICY.sections.mega_banner.maxItems)
        patch({ bannerIds: [...selectedIds, id] });
    } else if (candidate.sectionType === 'brand_row') {
      if (selectedIds.length < HOMEPAGE_COMPOSITION_POLICY.sections.brand_row.maxItems)
        patch({ brandIds: [...selectedIds, id] });
    } else if (candidate.sectionType === 'category_row') {
      if (selectedIds.length < HOMEPAGE_COMPOSITION_POLICY.sections.category_row.maxItems)
        patch({ categoryIds: [...selectedIds, id] });
    }
  }

  function removeSelected(id: string) {
    if (candidate.sectionType === 'mega_banner')
      patch({ bannerIds: candidate.bannerIds.filter((item) => item !== id) });
    else if (candidate.sectionType === 'brand_row')
      patch({ brandIds: candidate.brandIds.filter((item) => item !== id) });
    else if (candidate.sectionType === 'category_row')
      patch({ categoryIds: candidate.categoryIds.filter((item) => item !== id) });
  }

  function updateSearch(event: ChangeEvent<HTMLInputElement>) {
    setQuery(event.target.value);
  }

  function add() {
    if (disabled || !homeSectionReady(candidate)) {
      setFormMessage('ابتدا محتوای موردنیاز این سکشن را مشخص کنید.');
      return;
    }
    onAdd(preparedHomeSection(candidate));
    const sectionType = candidate.sectionType;
    resetType(sectionType);
    setFormMessage('سکشن به چیدمان اضافه شد. برای نمایش در سایت، تغییرات را ذخیره کنید.');
  }

  function optionName(id: string, source: HomeResourceOption[]): string {
    return source.find((item) => item.id === id)?.label ?? id;
  }

  const requiresContent = !['brand_row', 'category_row', 'readings'].includes(
    candidate.sectionType,
  );

  return (
    <section className="panel-card home-composer-add" aria-labelledby="home-composer-add-heading">
      <div className="home-composer-add__heading">
        <div>
          <span className="home-composer-add__eyebrow">ساختار صفحه اصلی</span>
          <h2 id="home-composer-add-heading">افزودن سکشن جدید</h2>
          <p>نوع سکشن و محتوای ساخته‌شده را انتخاب کنید؛ نیازی به ساخت دوباره محتوا نیست.</p>
        </div>
        <span className="home-composer-add__hint">۱. انتخاب نوع ← ۲. انتخاب محتوا ← ۳. افزودن</span>
      </div>

      <div className="home-composer-add__fields">
        <label>
          نوع سکشن
          <select
            value={candidate.sectionType}
            disabled={disabled}
            onChange={(event) => resetType(event.target.value as HomeSectionType)}
          >
            {Object.entries(homeSectionLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          عنوان سکشن (اختیاری)
          <input
            value={candidate.title ?? ''}
            disabled={disabled}
            maxLength={180}
            placeholder="مثلاً پیشنهادهای ویژه"
            onChange={(event) => patch({ title: event.target.value || null })}
          />
        </label>
      </div>

      {!isReadings && (
        <div className="home-composer-add__resource">
          <div className="home-composer-add__resource-heading">
            <strong>انتخاب محتوا</strong>
            <span>
              {multi
                ? 'برای انتخاب چند مورد، هر بار یک گزینه را اضافه کنید.'
                : 'از میان آیتم‌های فعال انتخاب کنید.'}
            </span>
          </div>
          <div className="home-composer-add__picker">
            <label>
              جست‌وجو بر اساس نام یا شناسه
              <input
                type="search"
                value={query}
                disabled={disabled}
                placeholder="جست‌وجوی محتوا…"
                onChange={updateSearch}
              />
            </label>
            <label>
              {multi ? 'افزودن به سکشن' : 'محتوای متصل به سکشن'}
              <select
                value={multi ? '' : singleId}
                disabled={disabled || (multi && selectedIds.length >= selectionLimit)}
                onChange={(event) => {
                  if (multi) onMultiSelect(event.target.value);
                  else onSingleSelect(event.target.value);
                }}
              >
                <option value="">
                  {availableOptions.length ? 'یک مورد را انتخاب کنید' : 'موردی پیدا نشد'}
                </option>
                {availableOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {multi && selectedIds.length > 0 && (
            <div className="home-composer-add__selected" aria-label="آیتم‌های انتخاب‌شده">
              {selectedIds.map((id) => (
                <span className="home-composer-add__chip" key={id}>
                  {optionName(id, options)}
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={'برداشتن «' + optionName(id, options) + '»'}
                    onClick={() => removeSelected(id)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
          {!requiresContent && !selectedIds.length && (
            <p className="home-composer-add__note">
              انتخاب خالی یعنی نمایش همه موارد فعال. در صورت تمایل می‌توانید فهرست را محدود کنید.
            </p>
          )}
        </div>
      )}

      {isReadings && (
        <div className="home-composer-add__resource">
          <div className="home-composer-add__picker">
            <label>
              منبع خواندنی‌ها
              <select
                disabled={disabled}
                value={candidate.readingsSource ?? 'latest'}
                onChange={(event) => {
                  patch({
                    readingsSource: event.target.value as ReadingsSource,
                    readingArticleIds: [],
                    readingCategoryId: null,
                    readingTagId: null,
                  });
                  setQuery('');
                }}
              >
                <option value="latest">آخرین مطالب</option>
                <option value="featured">مطالب ویژه</option>
                <option value="manual">انتخاب دستی</option>
                <option value="category">دسته‌بندی محتوا</option>
                <option value="tag">تگ محتوا</option>
              </select>
            </label>
            {candidate.readingsSource === 'category' && (
              <label>
                دسته‌بندی محتوا
                <select
                  disabled={disabled}
                  value={candidate.readingCategoryId ?? ''}
                  onChange={(event) => patch({ readingCategoryId: event.target.value || null })}
                >
                  <option value="">انتخاب کنید</option>
                  {resources.contentCategories
                    .filter((item) => item.active)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {candidate.readingsSource === 'tag' && (
              <label>
                تگ محتوا
                <select
                  disabled={disabled}
                  value={candidate.readingTagId ?? ''}
                  onChange={(event) => patch({ readingTagId: event.target.value || null })}
                >
                  <option value="">انتخاب کنید</option>
                  {resources.contentTags
                    .filter((item) => item.active)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>
          {candidate.readingsSource === 'manual' && (
            <>
              <div className="home-composer-add__picker">
                <label>
                  جست‌وجوی مقاله
                  <input
                    type="search"
                    value={query}
                    disabled={disabled}
                    onChange={updateSearch}
                    placeholder="عنوان مقاله…"
                  />
                </label>
                <label>
                  افزودن مقاله منتشرشده
                  <select
                    disabled={
                      disabled ||
                      selectedArticles.length >=
                        HOMEPAGE_COMPOSITION_POLICY.sections.readings.maxItems
                    }
                    value=""
                    onChange={(event) => {
                      if (event.target.value)
                        patch({ readingArticleIds: [...selectedArticles, event.target.value] });
                    }}
                  >
                    <option value="">انتخاب کنید</option>
                    {visibleArticles.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="home-composer-add__selected" aria-label="مقاله‌های انتخاب‌شده">
                {selectedArticles.map((id) => (
                  <span className="home-composer-add__chip" key={id}>
                    {optionName(id, articleOptions)}
                    <button
                      type="button"
                      aria-label={'برداشتن مقاله ' + optionName(id, articleOptions)}
                      disabled={disabled}
                      onClick={() =>
                        patch({
                          readingArticleIds: selectedArticles.filter((item) => item !== id),
                        })
                      }
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className="home-composer-add__footer">
        <label className="home-composer-add__enabled">
          <input
            type="checkbox"
            checked={candidate.enabled}
            disabled={disabled}
            onChange={(event) => patch({ enabled: event.target.checked })}
          />
          نمایش سکشن در هوم‌پیج
        </label>
        <div className="home-composer-add__footer-actions">
          <span role="status">
            {formMessage ||
              (!homeSectionReady(candidate)
                ? 'محتوای سکشن را انتخاب کنید.'
                : 'آماده افزودن به چیدمان')}
          </span>
          <button
            type="button"
            className="button button--primary"
            disabled={disabled || !homeSectionReady(candidate)}
            onClick={add}
          >
            + افزودن سکشن
          </button>
        </div>
      </div>
    </section>
  );
}
