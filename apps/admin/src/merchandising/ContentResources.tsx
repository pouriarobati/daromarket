import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { adminMediaUrl } from '../media-url.js';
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
  const url = [...media.derivatives].sort((a, b) => b.width - a.width)[0]?.url;
  return url ? adminMediaUrl(url) : null;
}

function adminMediaPreviewUrl(media: S['MediaAdmin'] | null): string | null {
  if (!media?.manifest) return null;
  const url = [...media.manifest.derivatives].sort((a, b) => b.width - a.width)[0]?.url;
  return url ? adminMediaUrl(url) : null;
}

function dateFa(value: string) {
  return new Date(value).toLocaleDateString('fa-IR');
}

type DynamicTargetType = 'product_collection' | 'brand' | 'category' | 'subcategory' | 'product';
type BannerRatio = S['MerchandisingBannerAdmin']['ratio'];
const bannerRatioOptions: ReadonlyArray<{ value: BannerRatio; label: string }> = [
  { value: '1:5', label: '0.2 — عمودی بسیار بلند (1:5)' },
  { value: '1:3', label: '0.33 — عمودی بلند (1:3)' },
  { value: '1:2', label: '0.5 — عمودی (1:2)' },
  { value: '3:4', label: '0.75 — عمودی (3:4)' },
  { value: '1:1', label: '1 — مربع (1:1)' },
  { value: '16:9', label: '1.77 — افقی (16:9)' },
  { value: '2:1', label: '2 — افقی (2:1)' },
  { value: '21:9', label: '2.33 — فوق عریض (21:9)' },
  { value: '3:1', label: '3 — عریض (3:1)' },
];

function previewMaxWidth(ratio: BannerRatio): number {
  const [widthPart = '1', heightPart = '1'] = ratio.split(':');
  const width = Number(widthPart);
  const height = Number(heightPart);
  return width < height ? Math.round((480 * width) / height) : 840;
}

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
  const [previewMedia, setPreviewMedia] = useState<S['MediaAdmin'] | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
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
    setPreviewMedia(
      value.mediaAssetId && capabilities.includes('media.manage')
        ? await api.call('admin.media.get', { params: { id: value.mediaAssetId } })
        : null,
    );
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

  useEffect(
    () => () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    },
    [localPreviewUrl],
  );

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
  const activePreviewUrl = localPreviewUrl ?? adminMediaPreviewUrl(previewMedia);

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
                  {bannerRatioOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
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
                  لینک / مسیر مقصد (اختیاری؛ خالی = بنر بدون کلیک)
                  <input
                    name="targetPath"
                    defaultValue={current?.targetPath ?? ''}
                    placeholder="/product/example/"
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
                onFile={(file) => setLocalPreviewUrl(file ? URL.createObjectURL(file) : null)}
              />
            )}
          </section>

          <section className="editor-section banner-editor-preview">
            <div>
              <h2>پیش‌نمایش بنر</h2>
              <p className="muted">
                پیش‌نمایش با نسبت تصویر انتخاب‌شده؛ فایل جدید قبل از آپلود نمایش داده می‌شود.
              </p>
            </div>
            <div
              className="banner-editor-preview__canvas"
              style={{ aspectRatio: ratio.replace(':', ' / '), maxWidth: previewMaxWidth(ratio) }}
            >
              {activePreviewUrl ? (
                <img src={activePreviewUrl} alt={current?.altText || 'پیش‌نمایش بنر'} />
              ) : (
                <span>برای مشاهده پیش‌نمایش، تصویر بنر را انتخاب کنید.</span>
              )}
            </div>
            <div className="banner-editor-preview__meta">
              <span>
                Ratio: <b dir="ltr">{ratio}</b>
              </span>
              <span>
                مقصد:{' '}
                <b>{targetMode === 'link' ? 'لینک مستقیم' : dynamicTargetLabels[targetType]}</b>
              </span>
            </div>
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

type LandingBuilderItem = {
  key: string;
  targetType: 'brand' | 'category' | 'product_collection';
  targetId: string;
  targetLabel: string;
  title: string;
  mediaAssetId: string | null;
  file: File | null;
};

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
  const [builder, setBuilder] = useState<LandingBuilderItem[]>([]);
  const [error, setError] = useState('');
  const [targetType, setTargetType] = useState<LandingBuilderItem['targetType']>('brand');
  const [targetQuery, setTargetQuery] = useState('');
  const [targetOptions, setTargetOptions] = useState<DynamicTargetOption[]>([]);
  const [targetId, setTargetId] = useState('');
  const [itemTitle, setItemTitle] = useState('');
  const [itemFile, setItemFile] = useState<File | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const canEdit = capabilities.includes('content.edit'),
    canPublish = capabilities.includes('content.publish');
  const canUpload = capabilities.includes('media.upload') && capabilities.includes('media.manage');

  async function refreshList(search = '') {
    setItems(await allLandings(search));
  }
  async function refreshItem() {
    if (!id) return;
    const value = await api.call('admin.landing.get', { params: { id } });
    setItem(value);
    setBuilder(
      value.items.map((x) => ({
        key: x.id,
        targetType: x.targetType,
        targetId: x.targetId,
        targetLabel: x.targetId,
        title: x.title ?? '',
        mediaAssetId: x.mediaAssetId,
        file: null,
      })),
    );
  }
  useEffect(() => {
    void (id ? refreshItem() : create ? Promise.resolve() : refreshList()).catch((r) =>
      setError(errorMessage(r)),
    );
  }, [id, create]);

  if (!id && !create)
    return (
      <>
        <div className="page-header">
          <div>
            <p className="breadcrumb">محتوا / لندینگ رو</p>
            <h1>Landing Row</h1>
            <p>ردیف‌های مستقل شامل Brand Page، Category و Product Collection.</p>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <SearchToolbar
          placeholder="جستجو در نام لندینگ رو"
          onSearch={refreshList}
          actions={
            canEdit ? (
              <Link className="button button--primary" to="/merchandising/landings/new">
                + ایجاد Landing Row
              </Link>
            ) : undefined
          }
        />
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>نام ادمین</th>
                <th>عنوان نمایشی</th>
                <th>آیتم‌ها</th>
                <th>وضعیت</th>
                <th>آخرین تغییر</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((x) => (
                <tr key={x.id}>
                  <td>
                    <b>{x.adminName}</b>
                  </td>
                  <td>{x.displayName ?? '—'}</td>
                  <td>{x.itemCount}</td>
                  <td>
                    <StatusBadge status={x.status} />
                  </td>
                  <td>{dateFa(x.updatedAt)}</td>
                  <td>
                    <Link className="table-action" to={'/merchandising/landings/' + x.id}>
                      ویرایش
                    </Link>
                  </td>
                </tr>
              ))}
              {!items.length && !error && (
                <tr>
                  <td colSpan={6}>لندینگی یافت نشد. برای شروع، یک لندینگ جدید بسازید.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </>
    );

  if (id && !item)
    return <p role={error ? 'alert' : 'status'}>{error || 'در حال دریافت Landing Row…'}</p>;
  const current = item;
  const reset = () => {
    setEditingKey(null);
    setTargetType('brand');
    setTargetId('');
    setTargetQuery('');
    setTargetOptions([]);
    setItemTitle('');
    setItemFile(null);
  };
  const addOrEdit = () => {
    if (!targetId) throw new Error('Target required');
    if (!editingKey && !itemFile) throw new Error('Image required');
    const label = targetOptions.find((x) => x.id === targetId)?.label ?? targetId;
    setBuilder((list) => {
      const value: LandingBuilderItem = {
        key: editingKey ?? crypto.randomUUID(),
        targetType,
        targetId,
        targetLabel: label,
        title: itemTitle,
        mediaAssetId: editingKey
          ? (list.find((x) => x.key === editingKey)?.mediaAssetId ?? null)
          : null,
        file:
          itemFile ?? (editingKey ? (list.find((x) => x.key === editingKey)?.file ?? null) : null),
      };
      return editingKey ? list.map((x) => (x.key === editingKey ? value : x)) : [...list, value];
    });
    reset();
  };

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">Landing Row / {id ? 'ویرایش' : 'ایجاد'}</p>
          <h1>{current?.adminName ?? 'ایجاد Landing Row'}</h1>
          {current && <StatusBadge status={current.status} />}
        </div>
        <Link className="button" to="/merchandising/landings">
          بازگشت
        </Link>
      </div>
      {error && <p role="alert">{error}</p>}
      {canEdit && (!current || current.status !== 'archived') && (
        <AdminForm
          key={current?.version ?? 'new'}
          label={id ? 'ذخیره Landing Row' : 'ایجاد Landing Row'}
          action={async (data) => {
            const written = [] as S['MerchandisingLandingItemWrite'][];
            for (const x of builder) {
              let mediaAssetId = x.mediaAssetId;
              if (x.file) mediaAssetId = await uploadReadyMedia(x.file);
              if (!mediaAssetId) throw new Error('Image required');
              written.push({
                targetType: x.targetType,
                targetId: x.targetId,
                title: x.title.trim() || null,
                mediaAssetId,
              });
            }
            if (!written.length) throw new Error('At least one item required');
            const body = {
              adminName: fieldText(data, 'adminName'),
              displayName: fieldText(data, 'displayName') || null,
              items: written,
            };
            if (!id) {
              const created = await api.call('admin.landing.create', { body });
              await navigate('/merchandising/landings/' + created.id);
              return;
            }
            const updated = await api.call('admin.landing.update', {
              params: { id },
              version: current!.version,
              body,
            });
            setItem(updated);
            setBuilder(
              updated.items.map((x) => ({
                key: x.id,
                targetType: x.targetType,
                targetId: x.targetId,
                targetLabel: x.targetId,
                title: x.title ?? '',
                mediaAssetId: x.mediaAssetId,
                file: null,
              })),
            );
          }}
        >
          <section className="editor-section">
            <h2>اطلاعات Landing Row</h2>
            <div className="form-grid">
              <AdminInput
                name="adminName"
                label="عنوان Landing Row در پنل ادمین"
                defaultValue={current?.adminName ?? ''}
              />
              <AdminInput
                name="displayName"
                label="عنوان نمایشی Landing Row سمت کاربر (اختیاری)"
                defaultValue={current?.displayName ?? ''}
                required={false}
              />
            </div>
          </section>
          <section className="editor-section">
            <h2>{editingKey ? 'ویرایش آیتم' : 'افزودن آیتم'}</h2>
            <div className="form-grid">
              <label>
                نوع آیتم
                <select
                  value={targetType}
                  onChange={(e) => {
                    setTargetType(e.target.value as LandingBuilderItem['targetType']);
                    setTargetId('');
                    setTargetOptions([]);
                  }}
                >
                  <option value="brand">Brand Page</option>
                  <option value="category">Category</option>
                  <option value="product_collection">Product Collection</option>
                </select>
              </label>
              <label>
                تایتل آیتم (اختیاری)
                <input
                  name="_itemTitle"
                  value={itemTitle}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    setItemTitle(e.target.value)
                  }
                />
              </label>
            </div>
            <div className="inline-search">
              <input
                type="search"
                value={targetQuery}
                onChange={(e) => setTargetQuery(e.target.value)}
                placeholder="جستجوی مقصد"
              />
              <button
                type="button"
                onClick={() =>
                  void searchDynamicTargets(targetType, targetQuery).then(setTargetOptions)
                }
              >
                جستجو
              </button>
            </div>
            <label>
              مقصد
              <select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                <option value="">انتخاب کنید</option>
                {targetOptions.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
            {canUpload && (
              <label>
                تصویر آیتم
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setItemFile(e.target.files?.[0] ?? null)}
                />
              </label>
            )}
            <div className="action-row">
              <button
                type="button"
                className="button button--primary"
                onClick={() => {
                  try {
                    addOrEdit();
                  } catch (e) {
                    setError(errorMessage(e));
                  }
                }}
              >
                {editingKey ? 'ثبت ویرایش آیتم' : 'افزودن به Landing Row'}
              </button>
              {editingKey && (
                <button type="button" className="button" onClick={reset}>
                  انصراف
                </button>
              )}
            </div>
          </section>
          <section className="editor-section">
            <h2>آیتم‌های Landing Row</h2>
            <p>برای تغییر ترتیب، آیتم‌ها را Drag & Drop کنید.</p>
            <div className="selection-list">
              {builder.map((x, index) => (
                <div
                  key={x.key}
                  className="selection-list__item"
                  draggable
                  onDragStart={() => setDragKey(x.key)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (!dragKey || dragKey === x.key) return;
                    setBuilder((list) => {
                      const from = list.findIndex((v) => v.key === dragKey),
                        to = list.findIndex((v) => v.key === x.key),
                        next = [...list];
                      const [m] = next.splice(from, 1);
                      if (m) next.splice(to, 0, m);
                      return next;
                    });
                    setDragKey(null);
                  }}
                >
                  <span>
                    <b>
                      {index + 1}. {x.title || x.targetLabel}
                    </b>
                    <small>
                      {dynamicTargetLabels[x.targetType]} ·{' '}
                      {x.file?.name ?? (x.mediaAssetId ? 'تصویر ثبت شده' : 'بدون تصویر')}
                    </small>
                  </span>
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingKey(x.key);
                        setTargetType(x.targetType);
                        setTargetId(x.targetId);
                        setTargetOptions([{ id: x.targetId, label: x.targetLabel }]);
                        setItemTitle(x.title);
                        setItemFile(x.file);
                      }}
                    >
                      ویرایش
                    </button>
                    <button
                      type="button"
                      onClick={() => setBuilder((v) => v.filter((i) => i.key !== x.key))}
                    >
                      حذف
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </AdminForm>
      )}
      {current && (
        <section className="editor-danger-zone">
          <h2>وضعیت Landing Row</h2>
          <div className="action-row">
            {current.status === 'draft' && canPublish && (
              <AsyncActionButton
                label="فعال کردن"
                className="button button--primary"
                action={async () =>
                  setItem(
                    await api.call('admin.landing.activate', {
                      params: { id: current.id },
                      version: current.version,
                      body: { reason: 'Landing row approved' },
                    }),
                  )
                }
              />
            )}{' '}
            {current.status !== 'archived' && canEdit && (
              <AsyncActionButton
                label="آرشیو"
                className="button button--danger"
                action={async () =>
                  setItem(
                    await api.call('admin.landing.archive', {
                      params: { id: current.id },
                      version: current.version,
                      body: { reason: 'Landing row retired' },
                    }),
                  )
                }
              />
            )}
          </div>
        </section>
      )}
    </>
  );
}
