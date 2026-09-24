import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { allBrands, allCategories, allCollections } from './data.js';
import {
  AdminForm,
  AdminInput,
  StatusBadge,
  SearchToolbar,
  errorMessage,
  fieldText,
  nullablePercent,
} from './AdminUi.js';

type S = components['schemas'];
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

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
    <label>
      آپلود لیست محصولات (CSV)
      <input
        type="file"
        accept=".csv,text/csv,text/plain"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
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
      <small>{message || 'ستون اول باید Product ID باشد؛ header اختیاری است.'}</small>
    </label>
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
  const canPublish = capabilities.includes('content.publish');
  const [collection, setCollection] = useState<S['ProductCollectionAdmin']>();
  const [items, setItems] = useState<S['ProductCollectionAdmin'][]>([]);
  const [productIds, setProductIds] = useState<string[]>([]);
  const [brandIds, setBrandIds] = useState<string[]>([]);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [productResults, setProductResults] = useState<S['ProductAdmin'][]>([]);
  const [productLabels, setProductLabels] = useState<Record<string, string>>({});
  const [brands, setBrands] = useState<S['BrandAdmin'][]>([]);
  const [categories, setCategories] = useState<S['CategoryAdmin'][]>([]);
  const [error, setError] = useState('');
  const [brandQuery, setBrandQuery] = useState('');
  const [categoryQuery, setCategoryQuery] = useState('');

  async function refreshCollection() {
    if (!id) return;
    const value = await api.call('admin.collection.get', { params: { id } });
    setCollection(value);
    setProductIds(value.productIds);
    setBrandIds(value.brandIds);
    setCategoryIds(value.categoryIds);
  }

  useEffect(() => {
    if (id) {
      void Promise.all([refreshCollection(), allBrands(), allCategories()])
        .then(([, brandValues, categoryValues]) => {
          setBrands(brandValues);
          setCategories(categoryValues);
        })
        .catch((reason) => setError(errorMessage(reason)));
    } else if (!create) {
      void allCollections().then(setItems, (reason) => setError(errorMessage(reason)));
    }
  }, [id, create]);

  if (create)
    return (
      <>
        <div className="page-header">
          <div>
            <p className="breadcrumb"><Link to="/merchandising/collections">پروداکت کالکشن‌ها</Link> / ایجاد</p>
            <h1>ایجاد پروداکت کالکشن</h1>
            <p>ابتدا نام‌های کالکشن را ثبت کنید؛ انتخاب محصولات و Ruleها در مرحله بعد انجام می‌شود.</p>
          </div>
          <Link className="button" to="/merchandising/collections">بازگشت به لیست</Link>
        </div>
        {error && <p role="alert">{error}</p>}
        {canEdit && (
          <AdminForm
            className="editor-form"
            label="ایجاد پروداکت کالکشن"
            action={async (data) => {
              const created = await api.call('admin.collection.create', {
                body: {
                  adminName: fieldText(data, 'adminName'),
                  displayName: fieldText(data, 'displayName') || null,
                  sortMode: 'newest',
                  includeDescendantCategories: true,
                },
              });
              await navigate('/merchandising/collections/' + created.id);
            }}
          >
            <div className="form-grid">
              <AdminInput name="adminName" label="نام کالکشن در پنل ادمین" />
              <AdminInput name="displayName" label="نام نمایشی کالکشن (اختیاری)" required={false} />
            </div>
          </AdminForm>
        )}
      </>
    );

  if (!id)
    return (
      <>
        <div className="page-header">
          <div>
            <p className="breadcrumb">مارکتینگ / Merchandising</p>
            <h1>پروداکت کالکشن‌ها</h1>
            <p>مجموعه‌های دستی یا Rule-based برای Home و placementهای فروشگاهی.</p>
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
                <th>Sort</th>
                <th>محدوده تخفیف</th>
                <th>منابع</th>
                <th>آخرین تغییر</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const sourceCount =
                  item.productIds.length + item.brandIds.length + item.categoryIds.length;
                return (
                  <tr key={item.id}>
                    <td><code>{item.id.slice(0, 8)}</code></td>
                    <td><b>{item.adminName}</b></td>
                    <td>{item.displayName || '—'}</td>
                    <td><StatusBadge status={item.status} /></td>
                    <td>{item.sortMode}</td>
                    <td>
                      {item.minDiscountPercent === null && item.maxDiscountPercent === null
                        ? '—'
                        : (item.minDiscountPercent ?? 0) + '٪ تا ' + (item.maxDiscountPercent ?? 100) + '٪'}
                    </td>
                    <td>
                      {sourceCount === 0
                        ? 'همه محصولات منتشرشده'
                        : item.productIds.length +
                          ' محصول / ' +
                          item.brandIds.length +
                          ' برند / ' +
                          item.categoryIds.length +
                          ' دسته'}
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

  const allProductsMode = productIds.length + brandIds.length + categoryIds.length === 0;

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">مارکتینگ / پروداکت کالکشن‌ها</p>
          <h1>{collection.adminName}</h1>
          <div className="status-row"><StatusBadge status={collection.status} /></div>
        </div>
        <Link className="button" to="/merchandising/collections">بازگشت به لیست</Link>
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
            const updated = await api.call('admin.collection.update', {
              params: { id: collection.id },
              version: collection.version,
              body: {
                adminName: fieldText(data, 'adminName'),
                displayName: fieldText(data, 'displayName') || null,
                sortMode: fieldText(data, 'sortMode') as NonNullable<S['ProductCollectionPatch']['sortMode']>,
                minDiscountPercent: nullablePercent(fieldText(data, 'minDiscount')),
                maxDiscountPercent: nullablePercent(fieldText(data, 'maxDiscount')),
                includeDescendantCategories: data.get('descendants') === 'on',
              },
            });
            setCollection(updated);
          }}
        >
          <div className="form-grid">
            <AdminInput name="adminName" label="نام در پنل ادمین" defaultValue={collection.adminName} />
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

      <section className="panel-card">
        <div className="panel-card__heading">
          <div>
            <h2>انتخاب محصولات</h2>
            <p>
              Product، Brand و Category با هم Union می‌شوند؛ سپس Discount Filter و Sort اعمال می‌شود.
            </p>
          </div>
        </div>

        {allProductsMode && (
          <div className="info-banner">
            حالت فعلی: همه محصولات Published کاندید هستند.
          </div>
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
                      onClick={() => setProductIds((values) => move(values, index, -1))}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => setProductIds((values) => move(values, index, 1))}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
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
                        brand.name.toLocaleLowerCase('fa').includes(brandQuery.toLocaleLowerCase('fa')),
                    )
                    .map((brand) => (
                      <option key={brand.id} value={brand.id}>{brand.name}</option>
                    ))}
                </select>
                <small>برای انتخاب چند مورد از Ctrl/Cmd استفاده کنید.</small>
              </section>

              <section className="source-picker">
                <div className="source-picker__heading">
                  <div>
                    <h3>انتخاب از دسته‌بندی</h3>
                    <p>Category و Subcategory مستقل قابل انتخاب هستند.</p>
                  </div>
                  <span className="source-count">{categoryIds.length}</span>
                </div>
                <input
                  type="search"
                  value={categoryQuery}
                  onChange={(event) => setCategoryQuery(event.target.value)}
                  placeholder="جستجوی دسته‌بندی"
                  aria-label="جستجوی دسته‌بندی"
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
                        {category.parentId ? '↳ ' : ''}{category.name}
                      </option>
                    ))}
                </select>
                <small>Include Descendants از تنظیمات اصلی کنترل می‌شود.</small>
              </section>
            </div>

            <AdminForm
              label="ذخیره انتخاب محصولات"
              action={async () => {
                const updated = await api.call('admin.collection.selection', {
                  params: { id: collection.id },
                  version: collection.version,
                  body: { productIds, brandIds, categoryIds },
                });
                setCollection(updated);
                setProductIds(updated.productIds);
                setBrandIds(updated.brandIds);
                setCategoryIds(updated.categoryIds);
              }}
            >
              <p>
                {productIds.length} محصول دستی، {brandIds.length} برند و {categoryIds.length} دسته انتخاب شده.
              </p>
            </AdminForm>
          </>
        )}
      </section>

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
          <AdminInput
            name="reason"
            label="دلیل فعال‌سازی"
            defaultValue="Ready for merchandising"
          />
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
