import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { allBanners, allLandings } from './data.js';
import {
  AdminFileInput,
  AdminForm,
  AdminInput,
  AsyncActionButton,
  SearchToolbar,
  StatusBadge,
  errorMessage,
  fieldText,
  uploadReadyMedia,
} from './AdminUi.js';

type S = components['schemas'];

function previewUrl(media: S['MediaView'] | null): string | null {
  if (!media) return null;
  return [...media.derivatives].sort((a, b) => b.width - a.width)[0]?.url ?? null;
}

function dateFa(value: string) {
  return new Date(value).toLocaleDateString('fa-IR');
}

type DynamicTargetType = 'product_collection' | 'brand' | 'category' | 'subcategory' | 'product';
type BannerRatio = '21:9' | '16:9' | '3:1' | '2:1' | '1:1';
type DynamicTargetOption = { id: string; label: string; meta?: string };

const dynamicTargetLabels: Record<DynamicTargetType, string> = {
  product_collection: 'پروداکت کالکشن',
  brand: 'برند پیج',
  category: 'کتگوری پیج',
  subcategory: 'ساب‌کتگوری پیج',
  product: 'پروداکت',
};

async function searchDynamicTargets(
  type: DynamicTargetType,
  query: string,
): Promise<DynamicTargetOption[]> {
  if (type === 'product_collection') {
    const result = await api.call('admin.collection.list', { query: { q: query, limit: 25 } });
    return result.items.map((item) => ({
      id: item.id,
      label: item.adminName,
      ...(item.displayName ? { meta: item.displayName } : {}),
    }));
  }
  if (type === 'brand') {
    const result = await api.call('admin.brand.list', { query: { q: query, limit: 25 } });
    return result.items.map((item) => ({ id: item.id, label: item.name }));
  }
  if (type === 'category' || type === 'subcategory') {
    const result = await api.call('admin.category.list', {
      query: { q: query, limit: 25, kind: type === 'category' ? 'root' : 'subcategory' },
    });
    return result.items.map((item) => ({ id: item.id, label: item.name }));
  }
  const result = await api.call('admin.product.list', { query: { q: query, limit: 25 } });
  return result.items.map((item) => ({ id: item.id, label: item.title }));
}

export function BannerAdmin({
  capabilities,
  id,
  create = false,
}: {
  capabilities: string[];
  id?: string;
  create?: boolean;
}) {
  const navigate = useNavigate();
  const [items, setItems] = useState<S['MerchandisingBannerListItem'][]>([]);
  const [item, setItem] = useState<S['MerchandisingBannerAdmin']>();
  const [error, setError] = useState('');
  const [targetMode, setTargetMode] = useState<'link' | 'dynamic'>('link');
  const [targetType, setTargetType] = useState<DynamicTargetType>('product_collection');
  const [targetQuery, setTargetQuery] = useState('');
  const [targetOptions, setTargetOptions] = useState<DynamicTargetOption[]>([]);
  const [targetId, setTargetId] = useState('');
  const [ratio, setRatio] = useState<BannerRatio>('16:9');
  const canEdit = capabilities.includes('content.edit');
  const canPublish = capabilities.includes('content.publish');
  const canUpload = capabilities.includes('media.upload') && capabilities.includes('media.manage');

  async function refreshList(search = '') {
    setItems(await allBanners(search));
  }
  async function refreshItem() {
    if (!id) return;
    const value = await api.call('admin.banner.get', { params: { id } });
    setItem(value);
    setTargetMode(value.targetMode);
    setTargetType(value.dynamicTargetType ?? 'product_collection');
    setTargetId(value.dynamicTargetId ?? '');
    setRatio(value.ratio);
    if (value.dynamicTargetType && value.dynamicTargetId) {
      setTargetOptions([
        {
          id: value.dynamicTargetId,
          label: 'آیتم انتخاب‌شده',
          meta: dynamicTargetLabels[value.dynamicTargetType],
        },
      ]);
    } else {
      setTargetOptions([]);
    }
  }

  useEffect(() => {
    const action = id ? refreshItem() : create ? Promise.resolve() : refreshList();
    void action.catch((reason) => setError(errorMessage(reason)));
  }, [id, create]);

  if (!id && !create)
    return (
      <>
        <div className="page-header">
          <div>
            <p className="breadcrumb">محتوا / بنرها</p>
            <h1>مدیریت بنرها</h1>
            <p>بنرهای قابل استفاده در مگابنر، بنر و بنر لیست صفحه اصلی.</p>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <SearchToolbar
          placeholder="جستجو در نام بنر"
          onSearch={refreshList}
          actions={
            canEdit ? (
              <Link className="button button--primary" to="/merchandising/banners/new">
                + ایجاد بنر
              </Link>
            ) : undefined
          }
        />
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>شناسه</th>
                <th>نام بنر</th>
                <th>تصویر</th>
                <th>وضعیت</th>
                <th>نوع مقصد</th>
                <th>Ratio</th>
                <th>آخرین تغییر</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((banner) => {
                const src = previewUrl(banner.media);
                return (
                  <tr key={banner.id}>
                    <td>
                      <code>{banner.id.slice(0, 8)}</code>
                    </td>
                    <td>
                      <b>{banner.adminName}</b>
                      <small>{banner.title || 'بدون عنوان نمایشی'}</small>
                    </td>
                    <td>
                      {src ? (
                        <img
                          className="table-thumbnail"
                          src={src}
                          alt={banner.altText}
                          loading="lazy"
                        />
                      ) : (
                        <span className="table-thumbnail table-thumbnail--empty">—</span>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={banner.status} />
                    </td>
                    <td>
                      {banner.targetMode === 'dynamic'
                        ? dynamicTargetLabels[banner.dynamicTargetType as DynamicTargetType]
                        : 'لینک'}
                    </td>
                    <td>
                      <code dir="ltr">{banner.ratio}</code>
                    </td>
                    <td>{dateFa(banner.updatedAt)}</td>
                    <td>
                      <Link className="table-action" to={'/merchandising/banners/' + banner.id}>
                        ویرایش
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {!items.length && (
                <tr>
                  <td colSpan={8}>
                    <div className="table-empty">بنری پیدا نشد.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </>
    );

  if (id && !item) return <p role={error ? 'alert' : 'status'}>{error || 'در حال دریافت بنر…'}</p>;

  const editing = Boolean(id);
  const current = item;

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">بنرها / {editing ? 'ویرایش' : 'ایجاد'}</p>
          <h1>{editing ? current!.adminName : 'ایجاد بنر'}</h1>
          {current && (
            <div className="status-row">
              <StatusBadge status={current.status} />
            </div>
          )}
        </div>
        <Link className="button" to="/merchandising/banners">
          بازگشت به لیست
        </Link>
      </div>

      {error && <p role="alert">{error}</p>}

      {canEdit && (!current || current.status !== 'archived') && (
        <AdminForm
          key={current?.version ?? 'new-banner'}
          className="editor-form"
          label={editing ? 'ذخیره تغییرات بنر' : 'ایجاد بنر'}
          action={async (data) => {
            const file = data.get('image');
            let mediaAssetId = current?.mediaAssetId ?? null;
            if (file instanceof File && file.size) {
              if (!canUpload) throw new Error('Media permission required');
              mediaAssetId = await uploadReadyMedia(file);
            }
            if (!mediaAssetId) throw new Error('Image required');
            if (targetMode === 'dynamic' && !targetId) throw new Error('Dynamic target required');

            const body = {
              adminName: fieldText(data, 'adminName'),
              title: fieldText(data, 'title') || null,
              altText: fieldText(data, 'altText'),
              mediaAssetId,
              targetMode,
              targetPath: targetMode === 'link' ? fieldText(data, 'targetPath') || null : null,
              dynamicTargetType: targetMode === 'dynamic' ? targetType : null,
              dynamicTargetId: targetMode === 'dynamic' ? targetId : null,
              ratio,
            };

            if (!editing) {
              const created = await api.call('admin.banner.create', { body });
              await navigate('/merchandising/banners/' + created.id);
              return;
            }
            setItem(
              await api.call('admin.banner.update', {
                params: { id: current!.id },
                version: current!.version,
                body,
              }),
            );
          }}
        >
          <section className="editor-section">
            <h2>اطلاعات بنر</h2>
            <div className="form-grid">
              <AdminInput
                name="adminName"
                label="نام داخلی بنر"
                defaultValue={current?.adminName ?? ''}
              />
              <AdminInput
                name="title"
                label="عنوان نمایشی (اختیاری)"
                defaultValue={current?.title ?? ''}
                required={false}
              />
              <AdminInput
                name="altText"
                label="متن جایگزین تصویر"
                defaultValue={current?.altText ?? ''}
              />
              <label>
                نسبت تصویر بنر
                <select
                  value={ratio}
                  onChange={(event) => setRatio(event.target.value as BannerRatio)}
                >
                  <option value="21:9">21:9 — فوق عریض</option>
                  <option value="16:9">16:9 — استاندارد</option>
                  <option value="3:1">3:1 — عریض</option>
                  <option value="2:1">2:1</option>
                  <option value="1:1">1:1 — مربع</option>
                </select>
              </label>
            </div>
          </section>

          <section className="editor-section">
            <h2>مقصد بنر</h2>
            <div className="form-grid">
              <label>
                نوع مقصد
                <select
                  value={targetMode}
                  onChange={(event) => {
                    const mode = event.target.value as 'link' | 'dynamic';
                    setTargetMode(mode);
                    if (mode === 'link') {
                      setTargetId('');
                      setTargetOptions([]);
                    }
                  }}
                >
                  <option value="link">لینک مستقیم</option>
                  <option value="dynamic">مقصد پویا</option>
                </select>
              </label>

              {targetMode === 'link' ? (
                <label>
                  لینک / مسیر مقصد
                  <input
                    name="targetPath"
                    defaultValue={current?.targetPath ?? ''}
                    placeholder="/product/example/"
                    required
                  />
                </label>
              ) : (
                <label>
                  نوع آیتم داینامیک
                  <select
                    value={targetType}
                    onChange={(event) => {
                      setTargetType(event.target.value as DynamicTargetType);
                      setTargetQuery('');
                      setTargetOptions([]);
                      setTargetId('');
                    }}
                  >
                    {Object.entries(dynamicTargetLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {targetMode === 'dynamic' && (
              <div className="dynamic-target-picker">
                <label>
                  جستجو در {dynamicTargetLabels[targetType]}
                  <div className="inline-controls">
                    <input
                      type="search"
                      value={targetQuery}
                      onChange={(event) => setTargetQuery(event.target.value)}
                      placeholder={'نام ' + dynamicTargetLabels[targetType] + ' را جستجو کنید'}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        void searchDynamicTargets(targetType, targetQuery).then(
                          setTargetOptions,
                          (reason) => setError(errorMessage(reason)),
                        );
                      }}
                    >
                      جستجو
                    </button>
                  </div>
                </label>
                <label>
                  آیتم انتخاب‌شده
                  <select
                    value={targetId}
                    required
                    onChange={(event) => setTargetId(event.target.value)}
                  >
                    <option value="">انتخاب کنید</option>
                    {targetOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                        {option.meta ? ' — ' + option.meta : ''}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </section>

          <section className="editor-section">
            <h2>تصویر</h2>
            {canUpload && (
              <AdminFileInput
                name="image"
                label={current?.mediaAssetId ? 'جایگزینی تصویر' : 'تصویر بنر'}
                accept="image/png,image/jpeg,image/webp"
                required={!current?.mediaAssetId}
              />
            )}
          </section>
        </AdminForm>
      )}

      {current && (
        <section className="editor-danger-zone">
          <h2>وضعیت بنر</h2>
          <div className="action-row">
            {current.status === 'draft' && canPublish && (
              <AsyncActionButton
                label="فعال کردن"
                className="button button--primary"
                action={async () => {
                  setItem(
                    await api.call('admin.banner.activate', {
                      params: { id: current.id },
                      version: current.version,
                      body: { reason: 'Banner approved for merchandising' },
                    }),
                  );
                }}
              />
            )}
            {current.status !== 'archived' && canEdit && (
              <AsyncActionButton
                label="آرشیو بنر"
                className="button button--danger"
                confirmText="بنر آرشیو شود؟ اگر در Home منتشرشده استفاده شده باشد عملیات رد می‌شود."
                action={async () => {
                  setItem(
                    await api.call('admin.banner.archive', {
                      params: { id: current.id },
                      version: current.version,
                      body: { reason: 'Banner retired' },
                    }),
                  );
                }}
              />
            )}
          </div>
        </section>
      )}
    </>
  );
}

export function LandingAdmin({
  capabilities,
  id,
  create = false,
}: {
  capabilities: string[];
  id?: string;
  create?: boolean;
}) {
  const navigate = useNavigate();
  const [items, setItems] = useState<S['MerchandisingLandingListItem'][]>([]);
  const [item, setItem] = useState<S['MerchandisingLandingAdmin']>();
  const [error, setError] = useState('');
  const canEdit = capabilities.includes('content.edit');
  const canPublish = capabilities.includes('content.publish');
  const canUpload = capabilities.includes('media.upload') && capabilities.includes('media.manage');

  async function refreshList(search = '') {
    setItems(await allLandings(search));
  }
  async function refreshItem() {
    if (id) setItem(await api.call('admin.landing.get', { params: { id } }));
  }

  useEffect(() => {
    const action = id ? refreshItem() : create ? Promise.resolve() : refreshList();
    void action.catch((reason) => setError(errorMessage(reason)));
  }, [id, create]);

  if (!id && !create)
    return (
      <>
        <div className="page-header">
          <div>
            <p className="breadcrumb">محتوا / لندینگ‌ها</p>
            <h1>مدیریت لندینگ‌ها</h1>
            <p>مقصدهای قابل استفاده در Landing Row و سایر placementهای محتوایی.</p>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <SearchToolbar
          placeholder="جستجو در نام لندینگ"
          onSearch={refreshList}
          actions={
            canEdit ? (
              <Link className="button button--primary" to="/merchandising/landings/new">
                + ایجاد لندینگ
              </Link>
            ) : undefined
          }
        />
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>شناسه</th>
                <th>عنوان</th>
                <th>تصویر</th>
                <th>وضعیت</th>
                <th>مسیر</th>
                <th>آخرین تغییر</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((landing) => {
                const src = previewUrl(landing.media);
                return (
                  <tr key={landing.id}>
                    <td>
                      <code>{landing.id.slice(0, 8)}</code>
                    </td>
                    <td>
                      <b>{landing.adminName}</b>
                      <small>{landing.title}</small>
                    </td>
                    <td>
                      {src ? (
                        <img
                          className="table-thumbnail"
                          src={src}
                          alt={landing.title}
                          loading="lazy"
                        />
                      ) : (
                        <span className="table-thumbnail table-thumbnail--empty">—</span>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={landing.status} />
                    </td>
                    <td>
                      <code dir="ltr">{landing.targetPath}</code>
                    </td>
                    <td>{dateFa(landing.updatedAt)}</td>
                    <td>
                      <Link className="table-action" to={'/merchandising/landings/' + landing.id}>
                        ویرایش
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {!items.length && (
                <tr>
                  <td colSpan={7}>
                    <div className="table-empty">لندینگی پیدا نشد.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </>
    );

  if (id && !item)
    return <p role={error ? 'alert' : 'status'}>{error || 'در حال دریافت لندینگ…'}</p>;

  const editing = Boolean(id);
  const current = item;

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">لندینگ‌ها / {editing ? 'ویرایش' : 'ایجاد'}</p>
          <h1>{editing ? current!.adminName : 'ایجاد لندینگ'}</h1>
          {current && (
            <div className="status-row">
              <StatusBadge status={current.status} />
            </div>
          )}
        </div>
        <Link className="button" to="/merchandising/landings">
          بازگشت به لیست
        </Link>
      </div>

      {error && <p role="alert">{error}</p>}

      {canEdit && (!current || current.status !== 'archived') && (
        <AdminForm
          key={current?.version ?? 'new-landing'}
          label={editing ? 'ذخیره تغییرات لندینگ' : 'ایجاد لندینگ'}
          action={async (data) => {
            const file = data.get('image');
            let mediaAssetId = current?.mediaAssetId ?? null;
            if (file instanceof File && file.size) {
              if (!canUpload) throw new Error('Media permission required');
              mediaAssetId = await uploadReadyMedia(file);
            }
            if (!editing) {
              const created = await api.call('admin.landing.create', {
                body: {
                  adminName: fieldText(data, 'adminName'),
                  title: fieldText(data, 'title'),
                  subtitle: fieldText(data, 'subtitle') || null,
                  targetPath: fieldText(data, 'targetPath'),
                  ...(mediaAssetId ? { mediaAssetId } : {}),
                },
              });
              await navigate('/merchandising/landings/' + created.id);
              return;
            }
            setItem(
              await api.call('admin.landing.update', {
                params: { id: current!.id },
                version: current!.version,
                body: {
                  adminName: fieldText(data, 'adminName'),
                  title: fieldText(data, 'title'),
                  subtitle: fieldText(data, 'subtitle') || null,
                  targetPath: fieldText(data, 'targetPath'),
                  mediaAssetId,
                },
              }),
            );
          }}
        >
          <div className="form-grid">
            <AdminInput
              name="adminName"
              label="نام داخلی"
              defaultValue={current?.adminName ?? ''}
            />
            <AdminInput name="title" label="عنوان نمایشی" defaultValue={current?.title ?? ''} />
            <AdminInput
              name="subtitle"
              label="زیرعنوان (اختیاری)"
              defaultValue={current?.subtitle ?? ''}
              required={false}
            />
            <AdminInput
              name="targetPath"
              label="مسیر لندینگ"
              defaultValue={current?.targetPath ?? ''}
            />
          </div>
          {canUpload && (
            <AdminFileInput
              name="image"
              label="تصویر (اختیاری)"
              accept="image/png,image/jpeg,image/webp"
            />
          )}
        </AdminForm>
      )}

      {current && (
        <section className="editor-danger-zone">
          <h2>وضعیت لندینگ</h2>
          <div className="action-row">
            {current.status === 'draft' && canPublish && (
              <AsyncActionButton
                label="فعال کردن"
                className="button button--primary"
                action={async () => {
                  setItem(
                    await api.call('admin.landing.activate', {
                      params: { id: current.id },
                      version: current.version,
                      body: { reason: 'Landing approved for merchandising' },
                    }),
                  );
                }}
              />
            )}
            {current.status !== 'archived' && canEdit && (
              <AsyncActionButton
                label="آرشیو لندینگ"
                className="button button--danger"
                confirmText="لندینگ آرشیو شود؟ اگر در Home منتشرشده استفاده شده باشد عملیات رد می‌شود."
                action={async () => {
                  setItem(
                    await api.call('admin.landing.archive', {
                      params: { id: current.id },
                      version: current.version,
                      body: { reason: 'Landing retired' },
                    }),
                  );
                }}
              />
            )}
          </div>
        </section>
      )}
    </>
  );
}
