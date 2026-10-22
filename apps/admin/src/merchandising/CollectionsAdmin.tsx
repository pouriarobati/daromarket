import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { allBrands, allCategories, allCollections } from './data.js';
import {
  AdminFileInput,
  AdminForm,
  AdminInput,
  StatusBadge,
  SearchToolbar,
  errorMessage,
  fieldText,
  nullablePercent,
  uploadReadyMedia,
} from './AdminUi.js';

type S = components['schemas'];

function CollectionColorPreview({
  type,
  color,
  from,
  to,
  angle,
}: {
  type: 'none' | 'solid' | 'linear_gradient' | 'radial_gradient';
  color: string;
  from: string;
  to: string;
  angle: number;
}) {
  const background =
    type === 'solid'
      ? color
      : type === 'linear_gradient'
        ? `linear-gradient(${angle}deg, ${from}, ${to})`
        : type === 'radial_gradient'
          ? `radial-gradient(circle, ${from}, ${to})`
          : 'transparent';
  return (
    <div className="collection-color-preview">
      <div className="collection-color-preview__label">
        <strong>پیش‌نمایش رنگ کالکشن</strong>
        <span>
          {type === 'none' ? 'بدون پس‌زمینه' : type === 'solid' ? color : `${from} → ${to}`}
        </span>
      </div>
      <div className="collection-color-preview__surface" style={{ background }}>
        <span>Product Collection</span>
      </div>
    </div>
  );
}
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const sortModeLabels: Record<string, string> = {
  manual: 'ترتیب دستی',
  newest: 'جدیدترین',
  price_asc: 'قیمت کم به زیاد',
  price_desc: 'قیمت زیاد به کم',
  discount_desc: 'بیشترین درصد تخفیف',
  discount_asc: 'کمترین درصد تخفیف (شامل صفر)',
  best_selling: 'پرفروش‌ترین در ۳۰ روز',
  name_asc: 'نام محصول',
};

function move<T>(values: T[], index: number, direction: -1 | 1) {
  const next = [...values];
  const target = index + direction;
  if (target < 0 || target >= next.length) return next;
  const sourceValue = next[index];
  const targetValue = next[target];
  if (sourceValue === undefined || targetValue === undefined) return next;
  next[index] = targetValue;
  next[target] = sourceValue;
  return next;
}

function CsvImporter({ onProducts }: { onProducts: (ids: string[]) => void }) {
  const [message, setMessage] = useState('');
  return (
    <div>
      <AdminFileInput
        name="collectionCsv"
        label="فایل فهرست محصولات (CSV)"
        accept=".csv,text/csv,text/plain"
        onFile={(file) => {
          if (!file) return;
          void file.text().then((raw) => {
            const values = raw
              .split(/\r?\n/)
              .map((line) => line.split(',')[0]?.trim().replace(/^"|"$/g, '') ?? '')
              .filter((value) => uuidPattern.test(value));
            const unique = [...new Set(values)];
            onProducts(unique);
            setMessage(unique.length + ' شناسه معتبر از فایل خوانده شد.');
          });
        }}
      />
      <small>
        {message || 'ستون اول باید شناسه محصول (Product ID) باشد؛ ردیف عنوان اختیاری است.'}
      </small>
    </div>
  );
}

export function CollectionsAdmin({
  id,
  create = false,
  capabilities,
}: {
  id?: string;
  create?: boolean;
  capabilities: string[];
}) {
  const navigate = useNavigate();
  const canEdit = capabilities.includes('content.edit');
  const canUpload = capabilities.includes('media.upload') && capabilities.includes('media.manage');
  const canPublish = capabilities.includes('content.publish');
  const [collection, setCollection] = useState<S['ProductCollectionAdmin']>();
  const [items, setItems] = useState<S['ProductCollectionAdmin'][]>([]);
  const [productIds, setProductIds] = useState<string[]>([]);
  const [brandIds, setBrandIds] = useState<string[]>([]);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [collectionIds, setCollectionIds] = useState<string[]>([]);
  const [searchQueries, setSearchQueries] = useState<string[]>([]);
  const [productResults, setProductResults] = useState<S['ProductAdmin'][]>([]);
  const [productLabels, setProductLabels] = useState<Record<string, string>>({});
  const [brands, setBrands] = useState<S['BrandAdmin'][]>([]);
  const [categories, setCategories] = useState<S['CategoryAdmin'][]>([]);
  const [availableCollections, setAvailableCollections] = useState<S['ProductCollectionAdmin'][]>(
    [],
  );
  const [error, setError] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [brandQuery, setBrandQuery] = useState('');
  const [categoryQuery, setCategoryQuery] = useState('');
  const [subcategoryQuery, setSubcategoryQuery] = useState('');
  const [collectionQuery, setCollectionQuery] = useState('');
  const [searchQueryDraft, setSearchQueryDraft] = useState('');
  const [backgroundType, setBackgroundType] = useState<
    'none' | 'solid' | 'linear_gradient' | 'radial_gradient'
  >('none');
  const [backgroundColor, setBackgroundColor] = useState('#f3f4f6');
  const [gradientFrom, setGradientFrom] = useState('#f3f4f6');
  const [gradientTo, setGradientTo] = useState('#e5e7eb');
  const [gradientAngle, setGradientAngle] = useState(135);
  const [sourceTab, setSourceTab] = useState<
    'products' | 'csv' | 'brand' | 'category' | 'subcategory' | 'collection' | 'search'
  >('products');

  async function refreshCollection() {
    if (!id) return;
    const value = await api.call('admin.collection.get', { params: { id } });
    setCollection(value);
    setProductIds(value.productIds);
    setBrandIds(value.brandIds);
    setCategoryIds(value.categoryIds);
    setCollectionIds(value.collectionIds);
    setSearchQueries(value.searchQueries);
    setBackgroundType(value.backgroundType);
    setBackgroundColor(value.backgroundColor ?? '#f3f4f6');
    setGradientFrom(value.gradientFrom ?? '#f3f4f6');
    setGradientTo(value.gradientTo ?? '#e5e7eb');
    setGradientAngle(value.gradientAngle);
  }

  useEffect(() => {
    if (id || create) {
      void Promise.all([
        id ? refreshCollection() : Promise.resolve(),
        allBrands(),
        allCategories(),
        allCollections(),
      ])
        .then(([, brandValues, categoryValues, collectionValues]) => {
          setBrands(brandValues);
          setCategories(categoryValues);
          setAvailableCollections(
            collectionValues.filter((value) => value.status !== 'archived' && value.id !== id),
          );
        })
        .catch((reason) => setError(errorMessage(reason)));
    } else {
      void allCollections().then(setItems, (reason) => setError(errorMessage(reason)));
    }
  }, [id, create]);

  if (create)
    return (
      <>
        <div className="page-header">
          <div>
            <p className="breadcrumb">
              <Link to="/merchandising/collections">پروداکت کالکشن‌ها</Link> / ایجاد
            </p>
            <h1>ایجاد پروداکت کالکشن</h1>
            <p>نام، منابع محصول، شیوه مرتب‌سازی و محدوده تخفیف را قبل از ایجاد نهایی مشخص کنید.</p>
          </div>
          <Link className="button" to="/merchandising/collections">
            بازگشت به لیست
          </Link>
        </div>
        {error && <p role="alert">{error}</p>}
        {canEdit && (
          <AdminForm
            className="editor-form"
            label="ایجاد پروداکت کالکشن"
            action={async (data) => {
              const leadFile = data.get('leadImage');
              const leadMediaAssetId =
                leadFile instanceof File && leadFile.size ? await uploadReadyMedia(leadFile) : null;
              const created = await api.call('admin.collection.create', {
                body: {
                  adminName: fieldText(data, 'adminName'),
                  displayName: fieldText(data, 'displayName') || null,
                  sortMode: fieldText(data, 'sortMode') as NonNullable<
                    S['ProductCollectionCreate']['sortMode']
                  >,
                  minDiscountPercent: nullablePercent(fieldText(data, 'minDiscountPercent')),
                  maxDiscountPercent: nullablePercent(fieldText(data, 'maxDiscountPercent')),
                  productIds,
                  brandIds,
                  categoryIds,
                  collectionIds,
                  searchQueries,
                  backgroundType: fieldText(data, 'backgroundType') as NonNullable<
                    S['ProductCollectionCreate']['backgroundType']
                  >,
                  backgroundColor: fieldText(data, 'backgroundColor') || null,
                  gradientFrom: fieldText(data, 'gradientFrom') || null,
                  gradientTo: fieldText(data, 'gradientTo') || null,
                  gradientAngle: Number(fieldText(data, 'gradientAngle') || 135),
                  leadMediaAssetId,
                },
              });
              await navigate('/merchandising/collections/' + created.id);
            }}
          >
            <section className="editor-section">
              <h2>اطلاعات کالکشن</h2>
              <div className="form-grid">
                <AdminInput name="adminName" label="نام کالکشن در پنل ادمین" />
                <AdminInput
                  name="displayName"
                  label="نام نمایشی کالکشن (اختیاری)"
                  required={false}
                />
                <label>
                  ترتیب نمایش محصولات
                  <select name="sortMode" defaultValue="newest">
                    <option value="manual">ترتیب دستی</option>
                    <option value="newest">جدیدترین</option>
                    <option value="price_asc">قیمت کم به زیاد</option>
                    <option value="price_desc">قیمت زیاد به کم</option>
                    <option value="discount_desc">بیشترین درصد تخفیف</option>
                    <option value="discount_asc">کمترین درصد تخفیف (شامل صفر)</option>
                    <option value="best_selling">پرفروش‌ترین در ۳۰ روز</option>
                    <option value="name_asc">نام محصول</option>
                  </select>
                </label>
                <AdminInput
                  name="minDiscountPercent"
                  label="حداقل درصد تخفیف (اختیاری)"
                  required={false}
                  type="number"
                />
                <AdminInput
                  name="maxDiscountPercent"
                  label="حداکثر درصد تخفیف (اختیاری)"
                  required={false}
                  type="number"
                />
              </div>
            </section>

            <section className="editor-section">
              <h2>ظاهر کالکشن</h2>
              <div className="form-grid">
                <label>
                  نوع پس‌زمینه
                  <select
                    name="backgroundType"
                    value={backgroundType}
                    onChange={(event) =>
                      setBackgroundType(event.target.value as typeof backgroundType)
                    }
                  >
                    <option value="none">بدون رنگ</option>
                    <option value="solid">رنگ ساده</option>
                    <option value="linear_gradient">گرادیانت خطی</option>
                    <option value="radial_gradient">گرادیانت شعاعی</option>
                  </select>
                </label>
                {backgroundType === 'solid' && (
                  <label>
                    رنگ پس‌زمینه
                    <div className="collection-color-field">
                      <input
                        type="color"
                        value={backgroundColor}
                        onChange={(event) => setBackgroundColor(event.target.value)}
                      />
                      <input
                        name="backgroundColor"
                        value={backgroundColor}
                        onChange={(event) => setBackgroundColor(event.target.value)}
                        pattern="^#[0-9A-Fa-f]{6}$"
                      />
                    </div>
                  </label>
                )}
                {(backgroundType === 'linear_gradient' || backgroundType === 'radial_gradient') && (
                  <>
                    <label>
                      رنگ شروع گرادیانت
                      <div className="collection-color-field">
                        <input
                          type="color"
                          value={gradientFrom}
                          onChange={(event) => setGradientFrom(event.target.value)}
                        />
                        <input
                          name="gradientFrom"
                          value={gradientFrom}
                          onChange={(event) => setGradientFrom(event.target.value)}
                          pattern="^#[0-9A-Fa-f]{6}$"
                        />
                      </div>
                    </label>
                    <label>
                      رنگ پایان گرادیانت
                      <div className="collection-color-field">
                        <input
                          type="color"
                          value={gradientTo}
                          onChange={(event) => setGradientTo(event.target.value)}
                        />
                        <input
                          name="gradientTo"
                          value={gradientTo}
                          onChange={(event) => setGradientTo(event.target.value)}
                          pattern="^#[0-9A-Fa-f]{6}$"
                        />
                      </div>
                    </label>
                  </>
                )}
                {backgroundType === 'linear_gradient' && (
                  <label>
                    زاویه گرادیانت
                    <input
                      name="gradientAngle"
                      type="number"
                      min="0"
                      max="360"
                      value={gradientAngle}
                      onChange={(event) => setGradientAngle(Number(event.target.value))}
                    />
                  </label>
                )}
              </div>
              <CollectionColorPreview
                type={backgroundType}
                color={backgroundColor}
                from={gradientFrom}
                to={gradientTo}
                angle={gradientAngle}
              />
              {canUpload && (
                <AdminFileInput
                  name="leadImage"
                  label="تصویر ابتدای پروداکت کالکشن (اختیاری)"
                  accept="image/png,image/jpeg,image/webp"
                />
              )}
            </section>

            <section className="editor-section collection-source-editor">
              <div className="editor-section__heading">
                <div>
                  <h2>انتخاب محصولات کالکشن</h2>
                  <p>
                    منابع مختلف می‌توانند هم‌زمان انتخاب شوند؛ نتیجه نهایی ترکیب همه انتخاب‌هاست.
                  </p>
                </div>
                <div className="source-summary">
                  <span>{productIds.length} محصول</span>
                  <span>{brandIds.length} برند</span>
                  <span>
                    {
                      categoryIds.filter(
                        (id) => categories.find((c) => c.id === id)?.parentId === null,
                      ).length
                    }{' '}
                    کتگوری
                  </span>
                  <span>
                    {
                      categoryIds.filter(
                        (id) => categories.find((c) => c.id === id)?.parentId !== null,
                      ).length
                    }{' '}
                    ساب‌کتگوری
                  </span>
                  <span>{collectionIds.length} کالکشن</span>
                  <span>{searchQueries.length} عبارت جستجو</span>
                </div>
              </div>

              <div
                className="collection-source-tabs"
                role="tablist"
                aria-label="روش انتخاب محصولات"
              >
                {(
                  [
                    ['products', 'محصولات'],
                    ['csv', 'آپلود CSV'],
                    ['brand', 'برند'],
                    ['category', 'کتگوری'],
                    ['subcategory', 'ساب‌کتگوری'],
                    ['collection', 'کالکشن موجود'],
                    ['search', 'عبارت جستجو'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={sourceTab === value}
                    className={
                      sourceTab === value
                        ? 'collection-source-tab is-active'
                        : 'collection-source-tab'
                    }
                    onClick={() => setSourceTab(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="collection-source-panel" role="tabpanel">
                {sourceTab === 'products' && (
                  <>
                    <div className="inline-controls">
                      <input
                        type="search"
                        value={productQuery}
                        onChange={(event) => setProductQuery(event.target.value)}
                        placeholder="نام محصول را جستجو کنید"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void api
                            .call('admin.product.list', { query: { q: productQuery, limit: 25 } })
                            .then(
                              (result) => setProductResults(result.items),
                              (reason) => setError(errorMessage(reason)),
                            )
                        }
                      >
                        جستجو
                      </button>
                    </div>
                    <div className="selection-results">
                      {productResults
                        .filter((product) => !productIds.includes(product.id))
                        .map((product) => (
                          <button
                            key={product.id}
                            type="button"
                            className="selection-chip"
                            onClick={() => {
                              setProductIds((current) => [...current, product.id]);
                              setProductLabels((current) => ({
                                ...current,
                                [product.id]: product.title,
                              }));
                            }}
                          >
                            + {product.title}
                          </button>
                        ))}
                    </div>
                    <div className="selection-list">
                      {productIds.map((productId, index) => (
                        <div className="selection-list__item" key={productId}>
                          <span>{productLabels[productId] ?? productId}</span>
                          <div>
                            <button
                              type="button"
                              aria-label={`انتقال «${productLabels[productId] ?? productId}» به بالا`}
                              onClick={() => setProductIds((v) => move(v, index, -1))}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              aria-label={`انتقال «${productLabels[productId] ?? productId}» به پایین`}
                              onClick={() => setProductIds((v) => move(v, index, 1))}
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              aria-label={`حذف «${productLabels[productId] ?? productId}»`}
                              onClick={() =>
                                setProductIds((v) => v.filter((id) => id !== productId))
                              }
                            >
                              حذف
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {sourceTab === 'csv' && (
                  <div className="source-picker">
                    <h3>آپلود لیست محصولات</h3>
                    <p>در نسخه فعلی ستون اول فایل CSV باید شناسه معتبر محصول (Product ID) باشد.</p>
                    <CsvImporter
                      onProducts={(ids) =>
                        setProductIds((current) => [...new Set([...current, ...ids])])
                      }
                    />
                  </div>
                )}

                {sourceTab === 'brand' && (
                  <div className="source-picker">
                    <div className="source-picker__heading">
                      <div>
                        <h3>انتخاب برند</h3>
                        <p>تمام محصولات منتشرشده برندهای انتخاب‌شده.</p>
                      </div>
                      <span className="source-count">{brandIds.length}</span>
                    </div>
                    <input
                      type="search"
                      value={brandQuery}
                      onChange={(event) => setBrandQuery(event.target.value)}
                      placeholder="جستجوی برند"
                    />
                    <select
                      multiple
                      value={brandIds}
                      onChange={(event) =>
                        setBrandIds(
                          Array.from(event.currentTarget.selectedOptions, (option) => option.value),
                        )
                      }
                    >
                      {brands
                        .filter(
                          (brand) =>
                            brand.status === 'active' &&
                            brand.name
                              .toLocaleLowerCase('fa')
                              .includes(brandQuery.toLocaleLowerCase('fa')),
                        )
                        .map((brand) => (
                          <option key={brand.id} value={brand.id}>
                            {brand.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                {sourceTab === 'category' && (
                  <div className="source-picker">
                    <div className="source-picker__heading">
                      <div>
                        <h3>انتخاب کتگوری</h3>
                        <p>فقط کتگوری‌های ریشه نمایش داده می‌شوند.</p>
                      </div>
                      <span className="source-count">
                        {
                          categoryIds.filter(
                            (id) => categories.find((c) => c.id === id)?.parentId === null,
                          ).length
                        }
                      </span>
                    </div>
                    <input
                      type="search"
                      value={categoryQuery}
                      onChange={(event) => setCategoryQuery(event.target.value)}
                      placeholder="جستجوی کتگوری"
                    />
                    <select
                      multiple
                      value={categoryIds.filter(
                        (id) => categories.find((c) => c.id === id)?.parentId === null,
                      )}
                      onChange={(event) => {
                        const roots = Array.from(
                          event.currentTarget.selectedOptions,
                          (option) => option.value,
                        );
                        const children = categoryIds.filter(
                          (id) => categories.find((c) => c.id === id)?.parentId !== null,
                        );
                        setCategoryIds([...roots, ...children]);
                      }}
                    >
                      {categories
                        .filter(
                          (category) =>
                            category.status === 'active' &&
                            category.parentId === null &&
                            category.name
                              .toLocaleLowerCase('fa')
                              .includes(categoryQuery.toLocaleLowerCase('fa')),
                        )
                        .map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                {sourceTab === 'subcategory' && (
                  <div className="source-picker">
                    <div className="source-picker__heading">
                      <div>
                        <h3>انتخاب ساب‌کتگوری</h3>
                        <p>ساب‌کتگوری‌ها مستقل از کتگوری والد قابل انتخاب‌اند.</p>
                      </div>
                      <span className="source-count">
                        {
                          categoryIds.filter(
                            (id) => categories.find((c) => c.id === id)?.parentId !== null,
                          ).length
                        }
                      </span>
                    </div>
                    <input
                      type="search"
                      value={subcategoryQuery}
                      onChange={(event) => setSubcategoryQuery(event.target.value)}
                      placeholder="جستجوی ساب‌کتگوری"
                    />
                    <select
                      multiple
                      value={categoryIds.filter(
                        (id) => categories.find((c) => c.id === id)?.parentId !== null,
                      )}
                      onChange={(event) => {
                        const children = Array.from(
                          event.currentTarget.selectedOptions,
                          (option) => option.value,
                        );
                        const roots = categoryIds.filter(
                          (id) => categories.find((c) => c.id === id)?.parentId === null,
                        );
                        setCategoryIds([...roots, ...children]);
                      }}
                    >
                      {categories
                        .filter(
                          (category) =>
                            category.status === 'active' &&
                            category.parentId !== null &&
                            category.name
                              .toLocaleLowerCase('fa')
                              .includes(subcategoryQuery.toLocaleLowerCase('fa')),
                        )
                        .map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                {sourceTab === 'collection' && (
                  <div className="source-picker">
                    <div className="source-picker__heading">
                      <div>
                        <h3>انتخاب از کالکشن موجود</h3>
                        <p>
                          محصولات resolve‌شده کالکشن‌های انتخاب‌شده به منبع این کالکشن اضافه
                          می‌شوند.
                        </p>
                      </div>
                      <span className="source-count">{collectionIds.length}</span>
                    </div>
                    <input
                      type="search"
                      value={collectionQuery}
                      onChange={(event) => setCollectionQuery(event.target.value)}
                      placeholder="جستجوی کالکشن"
                    />
                    <select
                      multiple
                      value={collectionIds}
                      onChange={(event) =>
                        setCollectionIds(
                          Array.from(event.currentTarget.selectedOptions, (option) => option.value),
                        )
                      }
                    >
                      {availableCollections
                        .filter((item) =>
                          (item.adminName + ' ' + (item.displayName ?? ''))
                            .toLocaleLowerCase('fa')
                            .includes(collectionQuery.toLocaleLowerCase('fa')),
                        )
                        .map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.adminName}
                            {item.displayName ? ' — ' + item.displayName : ''}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                {sourceTab === 'search' && (
                  <div className="source-picker">
                    <div className="source-picker__heading">
                      <div>
                        <h3>انتخاب با عبارت جستجو</h3>
                        <p>
                          نتیجه همان projection جستجوی عمومی و فقط محصولات منتشرشده را استفاده
                          می‌کند.
                        </p>
                      </div>
                      <span className="source-count">{searchQueries.length}</span>
                    </div>
                    <div className="inline-controls">
                      <input
                        type="search"
                        value={searchQueryDraft}
                        maxLength={200}
                        onChange={(event) => setSearchQueryDraft(event.target.value)}
                        placeholder="مثلاً ویتامین C"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const query = searchQueryDraft.trim();
                          if (!query || searchQueries.includes(query) || searchQueries.length >= 50)
                            return;
                          setSearchQueries((current) => [...current, query]);
                          setSearchQueryDraft('');
                        }}
                      >
                        افزودن عبارت
                      </button>
                    </div>
                    <div className="selection-list">
                      {searchQueries.map((query) => (
                        <div className="selection-list__item" key={query}>
                          <span>{query}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setSearchQueries((current) =>
                                current.filter((value) => value !== query),
                              )
                            }
                          >
                            حذف
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="info-banner">
                اگر هیچ محصول، برند، کتگوری، ساب‌کتگوری، کالکشن یا عبارت جستجویی انتخاب نشود، همه
                محصولات منتشرشده داخل کالکشن قرار می‌گیرند.
              </div>
            </section>
          </AdminForm>
        )}
      </>
    );

  if (!id)
    return (
      <>
        <div className="page-header">
          <div>
            <p className="breadcrumb">چیدمان فروشگاه / پروداکت کالکشن‌ها</p>
            <h1>پروداکت کالکشن‌ها</h1>
            <p>مجموعه‌های دستی یا قانون‌محور برای صفحه اصلی و جایگاه‌های فروشگاهی.</p>
          </div>
        </div>

        {error && <p role="alert">{error}</p>}

        <SearchToolbar
          placeholder="جستجو در نام کالکشن"
          onSearch={async (value) => setItems(await allCollections(value))}
          actions={
            canEdit ? (
              <Link className="button button--primary" to="/merchandising/collections/new">
                + ایجاد پروداکت کالکشن
              </Link>
            ) : undefined
          }
        />

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>شناسه</th>
                <th>نام داخلی</th>
                <th>نام نمایشی</th>
                <th>وضعیت</th>
                <th>مرتب‌سازی</th>
                <th>محدوده تخفیف</th>
                <th>منابع</th>
                <th>آخرین تغییر</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const sourceCount =
                  item.productIds.length +
                  item.brandIds.length +
                  item.categoryIds.length +
                  item.collectionIds.length +
                  item.searchQueries.length;
                return (
                  <tr key={item.id}>
                    <td>
                      <code>{item.id.slice(0, 8)}</code>
                    </td>
                    <td>
                      <b>{item.adminName}</b>
                    </td>
                    <td>{item.displayName || '—'}</td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td>{sortModeLabels[item.sortMode] ?? item.sortMode}</td>
                    <td>
                      {item.minDiscountPercent === null && item.maxDiscountPercent === null
                        ? '—'
                        : (item.minDiscountPercent ?? 0) +
                          '٪ تا ' +
                          (item.maxDiscountPercent ?? 100) +
                          '٪'}
                    </td>
                    <td>
                      {sourceCount === 0
                        ? 'همه محصولات منتشرشده'
                        : item.productIds.length +
                          ' محصول / ' +
                          item.brandIds.length +
                          ' برند / ' +
                          item.categoryIds.length +
                          ' کتگوری/ساب‌کتگوری / ' +
                          item.collectionIds.length +
                          ' کالکشن / ' +
                          item.searchQueries.length +
                          ' عبارت جستجو'}
                    </td>
                    <td>{new Date(item.updatedAt).toLocaleDateString('fa-IR')}</td>
                    <td>
                      <Link className="table-action" to={'/merchandising/collections/' + item.id}>
                        ویرایش
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </>
    );

  if (!collection)
    return <p role={error ? 'alert' : 'status'}>{error || 'در حال دریافت کالکشن…'}</p>;

  const allProductsMode =
    productIds.length +
      brandIds.length +
      categoryIds.length +
      collectionIds.length +
      searchQueries.length ===
    0;

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">مارکتینگ / پروداکت کالکشن‌ها</p>
          <h1>{collection.adminName}</h1>
          <div className="status-row">
            <StatusBadge status={collection.status} />
          </div>
        </div>
        <Link className="button" to="/merchandising/collections">
          بازگشت به لیست
        </Link>
      </div>

      {error && <p role="alert">{error}</p>}

      <nav className="section-nav" aria-label="بخش‌های کالکشن">
        <a href="#collection-general">تنظیمات اصلی</a>
        <a href="#collection-sources">انتخاب محصولات</a>
        <a href="#collection-lifecycle">وضعیت و انتشار</a>
      </nav>

      <span id="collection-general" className="section-anchor" />
      {canEdit && collection.status !== 'archived' && (
        <AdminForm
          key={'meta-' + collection.version}
          label="ذخیره تنظیمات کالکشن"
          action={async (data) => {
            const leadFile = data.get('leadImage');
            const leadMediaAssetId =
              leadFile instanceof File && leadFile.size
                ? await uploadReadyMedia(leadFile)
                : collection.leadMediaAssetId;
            const updated = await api.call('admin.collection.update', {
              params: { id: collection.id },
              version: collection.version,
              body: {
                adminName: fieldText(data, 'adminName'),
                displayName: fieldText(data, 'displayName') || null,
                sortMode: fieldText(data, 'sortMode') as NonNullable<
                  S['ProductCollectionPatch']['sortMode']
                >,
                minDiscountPercent: nullablePercent(fieldText(data, 'minDiscount')),
                maxDiscountPercent: nullablePercent(fieldText(data, 'maxDiscount')),
                backgroundType: fieldText(data, 'backgroundType') as NonNullable<
                  S['ProductCollectionPatch']['backgroundType']
                >,
                backgroundColor: fieldText(data, 'backgroundColor') || null,
                gradientFrom: fieldText(data, 'gradientFrom') || null,
                gradientTo: fieldText(data, 'gradientTo') || null,
                gradientAngle: Number(fieldText(data, 'gradientAngle') || 135),
                leadMediaAssetId,
              },
            });
            setCollection(updated);
          }}
        >
          <div className="form-grid">
            <AdminInput
              name="adminName"
              label="نام در پنل ادمین"
              defaultValue={collection.adminName}
            />
            <AdminInput
              name="displayName"
              label="نام نمایشی (اختیاری)"
              defaultValue={collection.displayName ?? ''}
              required={false}
            />
            <label>
              ترتیب نمایش
              <select name="sortMode" defaultValue={collection.sortMode}>
                <option value="manual">ترتیب دستی</option>
                <option value="newest">جدیدترین</option>
                <option value="price_asc">قیمت صعودی</option>
                <option value="price_desc">قیمت نزولی</option>
                <option value="discount_desc">بیشترین درصد تخفیف</option>
                <option value="discount_asc">کمترین درصد تخفیف (شامل صفر)</option>
                <option value="best_selling">پرفروش‌ترین در ۳۰ روز</option>
                <option value="name_asc">نام محصول</option>
              </select>
            </label>
            <AdminInput
              name="minDiscount"
              label="حداقل درصد تخفیف"
              type="number"
              min={0}
              max={100}
              defaultValue={collection.minDiscountPercent ?? ''}
              required={false}
            />
            <AdminInput
              name="maxDiscount"
              label="حداکثر درصد تخفیف"
              type="number"
              min={0}
              max={100}
              defaultValue={collection.maxDiscountPercent ?? ''}
              required={false}
            />
          </div>
          <section className="editor-section">
            <h2>ظاهر کالکشن</h2>
            <div className="form-grid">
              <label>
                نوع پس‌زمینه
                <select
                  name="backgroundType"
                  value={backgroundType}
                  onChange={(event) =>
                    setBackgroundType(event.target.value as typeof backgroundType)
                  }
                >
                  <option value="none">بدون رنگ</option>
                  <option value="solid">رنگ ساده</option>
                  <option value="linear_gradient">گرادیانت خطی</option>
                  <option value="radial_gradient">گرادیانت شعاعی</option>
                </select>
              </label>
              {backgroundType === 'solid' && (
                <label>
                  رنگ پس‌زمینه
                  <div className="collection-color-field">
                    <input
                      type="color"
                      value={backgroundColor}
                      onChange={(event) => setBackgroundColor(event.target.value)}
                    />
                    <input
                      name="backgroundColor"
                      value={backgroundColor}
                      onChange={(event) => setBackgroundColor(event.target.value)}
                      pattern="^#[0-9A-Fa-f]{6}$"
                    />
                  </div>
                </label>
              )}
              {(backgroundType === 'linear_gradient' || backgroundType === 'radial_gradient') && (
                <>
                  <label>
                    رنگ شروع گرادیانت
                    <div className="collection-color-field">
                      <input
                        type="color"
                        value={gradientFrom}
                        onChange={(event) => setGradientFrom(event.target.value)}
                      />
                      <input
                        name="gradientFrom"
                        value={gradientFrom}
                        onChange={(event) => setGradientFrom(event.target.value)}
                        pattern="^#[0-9A-Fa-f]{6}$"
                      />
                    </div>
                  </label>
                  <label>
                    رنگ پایان گرادیانت
                    <div className="collection-color-field">
                      <input
                        type="color"
                        value={gradientTo}
                        onChange={(event) => setGradientTo(event.target.value)}
                      />
                      <input
                        name="gradientTo"
                        value={gradientTo}
                        onChange={(event) => setGradientTo(event.target.value)}
                        pattern="^#[0-9A-Fa-f]{6}$"
                      />
                    </div>
                  </label>
                </>
              )}
              {backgroundType === 'linear_gradient' && (
                <label>
                  زاویه گرادیانت
                  <input
                    name="gradientAngle"
                    type="number"
                    min="0"
                    max="360"
                    value={gradientAngle}
                    onChange={(event) => setGradientAngle(Number(event.target.value))}
                  />
                </label>
              )}
            </div>
            <CollectionColorPreview
              type={backgroundType}
              color={backgroundColor}
              from={gradientFrom}
              to={gradientTo}
              angle={gradientAngle}
            />
            {canUpload && (
              <AdminFileInput
                name="leadImage"
                label="تصویر ابتدای پروداکت کالکشن (اختیاری)"
                accept="image/png,image/jpeg,image/webp"
              />
            )}
          </section>
          <label className="checkbox-row">
            <input
              type="checkbox"
              name="descendants"
              defaultChecked={collection.includeDescendantCategories}
            />
            محصولات زیر‌دسته‌ها هم وارد کالکشن شوند
          </label>
        </AdminForm>
      )}

      <section id="collection-sources" className="panel-card collection-anchor-target">
        <div className="panel-card__heading">
          <div>
            <h2>انتخاب محصولات</h2>
            <p>
              Product، Brand و Category با هم Union می‌شوند؛ سپس Discount Filter و Sort اعمال
              می‌شود.
            </p>
          </div>
        </div>

        {allProductsMode && (
          <div className="info-banner">حالت فعلی: همه محصولات Published کاندید هستند.</div>
        )}

        {canEdit && collection.status !== 'archived' && (
          <>
            <AdminForm
              label="جستجوی محصول"
              action={async (data) => {
                const result = await api.call('admin.product.list', {
                  query: { q: fieldText(data, 'q'), limit: 50 },
                });
                setProductResults(result.items);
                setProductLabels((previous) => ({
                  ...previous,
                  ...Object.fromEntries(result.items.map((item) => [item.id, item.title])),
                }));
              }}
            >
              <AdminInput name="q" label="نام محصول" />
            </AdminForm>

            {productResults.length > 0 && (
              <div className="selection-results">
                {productResults.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    className="selection-chip"
                    disabled={productIds.includes(product.id)}
                    onClick={() => setProductIds((values) => [...values, product.id])}
                  >
                    + {product.title}
                  </button>
                ))}
              </div>
            )}

            <CsvImporter
              onProducts={(values) =>
                setProductIds((current) => [...new Set([...current, ...values])])
              }
            />

            <div className="selection-list">
              {productIds.map((productId, index) => (
                <div key={productId} className="selection-list__item">
                  <span>{productLabels[productId] || productId}</span>
                  <div>
                    <button
                      type="button"
                      aria-label={`انتقال «${productLabels[productId] || productId}» به بالا`}
                      onClick={() => setProductIds((values) => move(values, index, -1))}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label={`انتقال «${productLabels[productId] || productId}» به پایین`}
                      onClick={() => setProductIds((values) => move(values, index, 1))}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      aria-label={`حذف «${productLabels[productId] || productId}»`}
                      onClick={() =>
                        setProductIds((values) => values.filter((value) => value !== productId))
                      }
                    >
                      حذف
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="collection-source-grid">
              <section className="source-picker">
                <div className="source-picker__heading">
                  <div>
                    <h3>انتخاب از برند</h3>
                    <p>تمام محصولات Published برندهای انتخاب‌شده وارد base set می‌شوند.</p>
                  </div>
                  <span className="source-count">{brandIds.length}</span>
                </div>
                <input
                  type="search"
                  value={brandQuery}
                  onChange={(event) => setBrandQuery(event.target.value)}
                  placeholder="جستجوی برند"
                  aria-label="جستجوی برند"
                />
                <select
                  multiple
                  value={brandIds}
                  onChange={(event) =>
                    setBrandIds(
                      Array.from(event.currentTarget.selectedOptions, (option) => option.value),
                    )
                  }
                >
                  {brands
                    .filter(
                      (brand) =>
                        brand.status === 'active' &&
                        brand.name
                          .toLocaleLowerCase('fa')
                          .includes(brandQuery.toLocaleLowerCase('fa')),
                    )
                    .map((brand) => (
                      <option key={brand.id} value={brand.id}>
                        {brand.name}
                      </option>
                    ))}
                </select>
                <small>برای انتخاب چند مورد از Ctrl/Cmd استفاده کنید.</small>
              </section>

              <section className="source-picker">
                <div className="source-picker__heading">
                  <div>
                    <h3>انتخاب از کتگوری / ساب‌کتگوری</h3>
                    <p>Category و Subcategory مستقل قابل انتخاب هستند.</p>
                  </div>
                  <span className="source-count">{categoryIds.length}</span>
                </div>
                <input
                  type="search"
                  value={categoryQuery}
                  onChange={(event) => setCategoryQuery(event.target.value)}
                  placeholder="جستجوی کتگوری یا ساب‌کتگوری"
                  aria-label="جستجوی کتگوری یا ساب‌کتگوری"
                />
                <select
                  multiple
                  value={categoryIds}
                  onChange={(event) =>
                    setCategoryIds(
                      Array.from(event.currentTarget.selectedOptions, (option) => option.value),
                    )
                  }
                >
                  {categories
                    .filter(
                      (category) =>
                        category.status === 'active' &&
                        category.name
                          .toLocaleLowerCase('fa')
                          .includes(categoryQuery.toLocaleLowerCase('fa')),
                    )
                    .map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.parentId ? '↳ ' : ''}
                        {category.name}
                      </option>
                    ))}
                </select>
                <small>Include Descendants از تنظیمات اصلی کنترل می‌شود.</small>
              </section>
            </div>

            <div className="collection-source-grid">
              <section className="source-picker">
                <div className="source-picker__heading">
                  <div>
                    <h3>انتخاب از کالکشن موجود</h3>
                    <p>محصولات resolve‌شده کالکشن‌های انتخاب‌شده به این کالکشن اضافه می‌شوند.</p>
                  </div>
                  <span className="source-count">{collectionIds.length}</span>
                </div>
                <input
                  type="search"
                  value={collectionQuery}
                  onChange={(event) => setCollectionQuery(event.target.value)}
                  placeholder="جستجوی کالکشن"
                />
                <select
                  multiple
                  value={collectionIds}
                  onChange={(event) =>
                    setCollectionIds(
                      Array.from(event.currentTarget.selectedOptions, (option) => option.value),
                    )
                  }
                >
                  {availableCollections
                    .filter((item) =>
                      (item.adminName + ' ' + (item.displayName ?? ''))
                        .toLocaleLowerCase('fa')
                        .includes(collectionQuery.toLocaleLowerCase('fa')),
                    )
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.adminName}
                        {item.displayName ? ' — ' + item.displayName : ''}
                      </option>
                    ))}
                </select>
              </section>

              <section className="source-picker">
                <div className="source-picker__heading">
                  <div>
                    <h3>انتخاب با عبارت جستجو</h3>
                    <p>هر عبارت از projection جستجوی عمومی resolve می‌شود.</p>
                  </div>
                  <span className="source-count">{searchQueries.length}</span>
                </div>
                <div className="inline-controls">
                  <input
                    type="search"
                    value={searchQueryDraft}
                    maxLength={200}
                    onChange={(event) => setSearchQueryDraft(event.target.value)}
                    placeholder="مثلاً ویتامین C"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const query = searchQueryDraft.trim();
                      if (!query || searchQueries.includes(query) || searchQueries.length >= 50)
                        return;
                      setSearchQueries((current) => [...current, query]);
                      setSearchQueryDraft('');
                    }}
                  >
                    افزودن عبارت
                  </button>
                </div>
                <div className="selection-list">
                  {searchQueries.map((query) => (
                    <div className="selection-list__item" key={query}>
                      <span>{query}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSearchQueries((current) => current.filter((value) => value !== query))
                        }
                      >
                        حذف
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <AdminForm
              label="ذخیره انتخاب محصولات"
              action={async () => {
                const updated = await api.call('admin.collection.selection', {
                  params: { id: collection.id },
                  version: collection.version,
                  body: { productIds, brandIds, categoryIds, collectionIds, searchQueries },
                });
                setCollection(updated);
                setProductIds(updated.productIds);
                setBrandIds(updated.brandIds);
                setCategoryIds(updated.categoryIds);
                setCollectionIds(updated.collectionIds);
                setSearchQueries(updated.searchQueries);
              }}
            >
              <p>
                {productIds.length} محصول دستی، {brandIds.length} برند، {categoryIds.length}{' '}
                کتگوری/ساب‌کتگوری، {collectionIds.length} کالکشن و {searchQueries.length} عبارت
                جستجو انتخاب شده.
              </p>
            </AdminForm>
          </>
        )}
      </section>

      <div id="collection-lifecycle" className="collection-anchor-target" />
      {collection.status === 'draft' && canPublish && (
        <AdminForm
          label="فعال کردن کالکشن"
          action={async (data) => {
            setCollection(
              await api.call('admin.collection.activate', {
                params: { id: collection.id },
                version: collection.version,
                body: { reason: fieldText(data, 'reason') },
              }),
            );
          }}
        >
          <AdminInput name="reason" label="دلیل فعال‌سازی" defaultValue="Ready for merchandising" />
        </AdminForm>
      )}

      {collection.status !== 'archived' && canEdit && (
        <AdminForm
          label="آرشیو کالکشن"
          action={async (data) => {
            setCollection(
              await api.call('admin.collection.archive', {
                params: { id: collection.id },
                version: collection.version,
                body: { reason: fieldText(data, 'reason') },
              }),
            );
          }}
        >
          <AdminInput name="reason" label="دلیل آرشیو" />
          <p className="muted">
            اگر در Home Published استفاده شده باشد، ابتدا باید از تمپلیت حذف و نسخه جدید منتشر شود.
          </p>
        </AdminForm>
      )}
    </>
  );
}
