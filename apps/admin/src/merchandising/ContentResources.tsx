import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { adminMediaUrl } from '../media-url.js';
import { allBanners, allLandings } from './data.js';
import { DeleteResourceButton } from './DeleteResourceButton.js';
import { UrlTargetPicker, assertLinkTarget, type UrlTargetKind } from './LinkTargetPicker.js';
import { SectionBackgroundPicker, type SectionBackground } from './SectionBackgroundPicker.js';
import {
  bannerRatioOptions,
  isBannerRatioPreset,
  previewMaxWidth,
  type BannerRatio,
} from './banner-ratios.js';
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
  const wide = media.manifest.derivatives.filter((asset) => asset.profile.startsWith('home-wide-'));
  const variants = wide.length ? wide : media.manifest.derivatives;
  const url = [...variants].sort((a, b) => b.width - a.width)[0]?.url;
  return url ? adminMediaUrl(url) : null;
}

function dateFa(value: string) {
  return new Date(value).toLocaleDateString('fa-IR');
}

type DynamicTargetType = 'product_collection' | 'brand' | 'category' | 'subcategory' | 'product';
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
  const [linkKind, setLinkKind] = useState<UrlTargetKind>('internal');
  const [targetPath, setTargetPath] = useState('');
  const [openInNewTab, setOpenInNewTab] = useState(false);
  const [targetType, setTargetType] = useState<DynamicTargetType>('product_collection');
  const [targetQuery, setTargetQuery] = useState('');
  const [targetOptions, setTargetOptions] = useState<DynamicTargetOption[]>([]);
  const [targetId, setTargetId] = useState('');
  const [ratio, setRatio] = useState<BannerRatio>('2:1');
  const [previewMedia, setPreviewMedia] = useState<S['MediaAdmin'] | null>(null);
  const [mobilePreviewMedia, setMobilePreviewMedia] = useState<S['MediaAdmin'] | null>(null);
  const [localMobilePreviewUrl, setLocalMobilePreviewUrl] = useState<string | null>(null);
  const [localMobileDimensions, setLocalMobileDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [removeMobile, setRemoveMobile] = useState(false);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [localDimensions, setLocalDimensions] = useState<{ width: number; height: number } | null>(
    null,
  );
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
    setLinkKind(value.targetPath?.startsWith('https://') ? 'external' : 'internal');
    setTargetPath(value.targetPath ?? '');
    setOpenInNewTab(value.openInNewTab ?? false);
    setTargetType(value.dynamicTargetType ?? 'product_collection');
    setTargetId(value.dynamicTargetId ?? '');
    setRatio(value.ratio);
    setPreviewMedia(
      value.mediaAssetId && capabilities.includes('media.manage')
        ? await api.call('admin.media.get', { params: { id: value.mediaAssetId } })
        : null,
    );
    setMobilePreviewMedia(
      value.mobileMediaAssetId && capabilities.includes('media.manage')
        ? await api.call('admin.media.get', { params: { id: value.mobileMediaAssetId } })
        : null,
    );
    setRemoveMobile(false);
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
  useEffect(
    () => () => {
      if (localMobilePreviewUrl) URL.revokeObjectURL(localMobilePreviewUrl);
    },
    [localMobilePreviewUrl],
  );
  useEffect(() => {
    if (!localPreviewUrl) return;
    const image = new Image();
    image.onload = () =>
      setLocalDimensions({ width: image.naturalWidth, height: image.naturalHeight });
    image.src = localPreviewUrl;
    return () => {
      image.onload = null;
    };
  }, [localPreviewUrl]);
  useEffect(() => {
    setLocalMobileDimensions(null);
    if (!localMobilePreviewUrl) return;
    const image = new Image();
    image.onload = () =>
      setLocalMobileDimensions({ width: image.naturalWidth, height: image.naturalHeight });
    image.src = localMobilePreviewUrl;
    return () => {
      image.onload = null;
    };
  }, [localMobilePreviewUrl]);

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
  const activeMobilePreviewUrl = removeMobile
    ? activePreviewUrl
    : (localMobilePreviewUrl ?? adminMediaPreviewUrl(mobilePreviewMedia) ?? activePreviewUrl);
  const mobilePreviewDimensions = !removeMobile
    ? (localMobileDimensions ??
      (mobilePreviewMedia?.width && mobilePreviewMedia.height
        ? { width: mobilePreviewMedia.width, height: mobilePreviewMedia.height }
        : null))
    : null;
  const dimensions =
    localDimensions ??
    (previewMedia?.width && previewMedia.height
      ? { width: previewMedia.width, height: previewMedia.height }
      : null);
  const [frameWidth, frameHeight] = ratio.split(':').map(Number);
  const ratioMismatch =
    dimensions && frameWidth && frameHeight
      ? Math.abs(dimensions.width / dimensions.height - frameWidth / frameHeight) /
          (frameWidth / frameHeight) >
        0.05
      : false;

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
              mediaAssetId = await uploadReadyMedia(file, 'banner');
            }
            if (!mediaAssetId) throw new Error('Image required');
            const mobileFile = data.get('mobileImage');
            let mobileMediaAssetId = removeMobile ? null : (current?.mobileMediaAssetId ?? null);
            if (!removeMobile && mobileFile instanceof File && mobileFile.size) {
              if (!canUpload) throw new Error('Media permission required');
              mobileMediaAssetId = await uploadReadyMedia(mobileFile, 'banner');
            }
            if (targetMode === 'dynamic' && !targetId) throw new Error('Dynamic target required');
            if (targetMode === 'link') assertLinkTarget(targetPath, linkKind, true);

            const body = {
              adminName: fieldText(data, 'adminName'),
              title: fieldText(data, 'title') || null,
              altText: fieldText(data, 'altText'),
              mediaAssetId,
              mobileMediaAssetId,
              targetMode,
              targetPath: targetMode === 'link' ? targetPath.trim() || null : null,
              openInNewTab:
                targetMode === 'link' &&
                linkKind === 'external' &&
                Boolean(targetPath.trim()) &&
                openInNewTab,
              dynamicTargetType: targetMode === 'dynamic' ? targetType : null,
              dynamicTargetId: targetMode === 'dynamic' ? targetId : null,
              ratio,
            };

            if (!editing) {
              const created = await api.call('admin.banner.create', { body });
              await navigate('/merchandising/banners/' + created.id);
              return;
            }
            const saved = await api.call('admin.banner.update', {
              params: { id: current!.id },
              version: current!.version,
              body,
            });
            setItem(saved);
            setLocalPreviewUrl(null);
            setLocalMobilePreviewUrl(null);
            void refreshItem().catch(() => {});
          }}
        >
          <details className="editor-section editor-section--collapsible" open>
            <summary className="editor-section__heading">
              <h2>اطلاعات بنر</h2>
            </summary>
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
                نسبت تصویر بنر (عرض : ارتفاع)
                <select
                  dir="ltr"
                  value={ratio}
                  onChange={(event) => setRatio(event.target.value as BannerRatio)}
                >
                  {!isBannerRatioPreset(ratio) && (
                    <option value={ratio}>{ratio} — نسبت قدیمی (حفظ تا زمان تغییر)</option>
                  )}
                  {bannerRatioOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <small className="muted">
                  عدد اول عرض و عدد دوم ارتفاع است؛ برای بنر اصلی با یک تصویر در موبایل و دسکتاپ
                  نسبت <b dir="ltr">2:1</b> پیشنهاد می‌شود (مثلاً ۱۶۰۰ × ۸۰۰).
                </small>
                {!isBannerRatioPreset(ratio) && (
                  <small className="muted">
                    این بنر با نسبت قدیمی ذخیره شده است. انتخاب یک نسبت جدید اختیاری است.
                  </small>
                )}
              </label>
            </div>
          </details>

          <details className="editor-section editor-section--collapsible" open>
            <summary className="editor-section__heading">
              <h2>مقصد بنر</h2>
            </summary>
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
                <UrlTargetPicker
                  kind={linkKind}
                  onKindChange={setLinkKind}
                  value={targetPath}
                  onValueChange={setTargetPath}
                  openInNewTab={openInNewTab}
                  onOpenInNewTab={setOpenInNewTab}
                  optional
                />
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
          </details>

          <details className="editor-section editor-section--collapsible" open>
            <summary className="editor-section__heading">
              <h2>تصویر</h2>
            </summary>
            {canUpload && (
              <AdminFileInput
                name="image"
                label={current?.mediaAssetId ? 'جایگزینی تصویر' : 'تصویر بنر'}
                accept="image/png,image/jpeg,image/webp"
                required={!current?.mediaAssetId}
                onFile={(file) => {
                  setLocalDimensions(null);
                  setLocalPreviewUrl(file ? URL.createObjectURL(file) : null);
                }}
              />
            )}
          </details>

          <details className="editor-section editor-section--collapsible">
            <summary className="editor-section__heading">
              <h2>تصویر جایگزین موبایل (فقط برای بنرهای قدیمی)</h2>
            </summary>
            <p className="muted">
              در طراحی جدید بنر ۲:۱ فقط یک تصویر اصلی لازم است و سایت اندازه مناسب هر نمایشگر را
              خودش انتخاب می‌کند. این گزینه صرفاً برای سازگاری با بنرهای قدیمی حفظ شده است.
            </p>
            {canUpload && (
              <AdminFileInput
                name="mobileImage"
                label={current?.mobileMediaAssetId ? 'جایگزینی تصویر موبایل' : 'آپلود تصویر موبایل'}
                accept="image/png,image/jpeg,image/webp"
                required={false}
                onFile={(file) => {
                  setLocalMobilePreviewUrl(file ? URL.createObjectURL(file) : null);
                  if (file) setRemoveMobile(false);
                }}
              />
            )}
            {current?.mobileMediaAssetId && (
              <label className="inline-controls">
                <input
                  type="checkbox"
                  checked={removeMobile}
                  onChange={(event) => setRemoveMobile(event.target.checked)}
                />
                حذف تصویر مخصوص موبایل و استفاده از تصویر دسکتاپ
              </label>
            )}
          </details>

          <details
            className="editor-section editor-section--collapsible banner-editor-preview"
            open
          >
            <summary className="editor-section__heading">
              <div>
                <h2>پیش‌نمایش بنر</h2>
                <p className="muted">
                  پیش‌نمایش با نسبت تصویر انتخاب‌شده؛ فایل جدید قبل از آپلود نمایش داده می‌شود.
                </p>
              </div>
            </summary>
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
            {ratioMismatch && dimensions && (
              <p role="status" className="muted">
                نسبت فایل ({dimensions.width}×{dimensions.height}) با نسبت انتخاب‌شده ({ratio})
                متفاوت است؛ بخشی از تصویر ممکن است در فروشگاه برش بخورد. نسبت بنر یا فایل تصویر را
                اصلاح کنید.
              </p>
            )}
            <h3>پیش‌نمایش موبایل</h3>
            <div
              className="banner-editor-preview__canvas"
              style={{
                maxWidth: 360,
                aspectRatio: mobilePreviewDimensions
                  ? `${mobilePreviewDimensions.width} / ${mobilePreviewDimensions.height}`
                  : ratio.replace(':', ' / '),
              }}
            >
              {activeMobilePreviewUrl ? (
                <img src={activeMobilePreviewUrl} alt={current?.altText || 'پیش‌نمایش موبایل'} />
              ) : (
                <span>تصویری انتخاب نشده است.</span>
              )}
            </div>
            {!localMobilePreviewUrl && (!current?.mobileMediaAssetId || removeMobile) && (
              <p className="muted">در موبایل از همان تصویر دسکتاپ استفاده خواهد شد.</p>
            )}
            <div className="banner-editor-preview__meta">
              <span>
                Ratio: <b dir="ltr">{ratio}</b>
              </span>
              <span>
                مقصد:{' '}
                <b>{targetMode === 'link' ? 'لینک مستقیم' : dynamicTargetLabels[targetType]}</b>
              </span>
            </div>
          </details>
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
            {canEdit && (
              <DeleteResourceButton
                name={current.adminName}
                onDelete={async () => {
                  await api.call('admin.banner.delete', {
                    params: { id: current.id },
                    version: current.version,
                    body: { reason: 'Permanent deletion confirmed in Admin' },
                  });
                  await navigate('/merchandising/banners');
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
  targetType: S['MerchandisingLandingItemWrite']['targetType'];
  targetId: string | null;
  targetUrl: string | null;
  openInNewTab: boolean;
  targetLabel: string;
  title: string;
  mediaAssetId: string | null;
  file: File | null;
  background: SectionBackground;
};

const emptyLandingItemBackground = (): SectionBackground => ({
  backgroundType: 'none',
  backgroundColor: null,
  gradientFrom: null,
  gradientTo: null,
  gradientAngle: 135,
});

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
  const [targetUrl, setTargetUrl] = useState('');
  const [itemOpenInNewTab, setItemOpenInNewTab] = useState(true);
  const [displayStyle, setDisplayStyle] =
    useState<S['MerchandisingLandingAdmin']['displayStyle']>('default');
  const [background, setBackground] = useState<SectionBackground>({
    backgroundType: 'none',
    backgroundColor: null,
    gradientFrom: null,
    gradientTo: null,
    gradientAngle: 90,
  });
  const [itemTitle, setItemTitle] = useState('');
  const [itemFile, setItemFile] = useState<File | null>(null);
  const [itemBackground, setItemBackground] = useState<SectionBackground>(
    emptyLandingItemBackground,
  );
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
    setDisplayStyle(value.displayStyle);
    setBackground({
      backgroundType: value.backgroundType,
      backgroundColor: value.backgroundColor,
      gradientFrom: value.gradientFrom,
      gradientTo: value.gradientTo,
      gradientAngle: value.gradientAngle,
    });
    setBuilder(
      value.items.map((x) => ({
        key: x.id,
        targetType: x.targetType,
        targetId: x.targetId,
        targetUrl: x.targetUrl,
        openInNewTab: x.openInNewTab,
        targetLabel: x.targetUrl ?? x.targetId ?? 'مقصد انتخاب‌شده',
        title: x.title ?? '',
        mediaAssetId: x.mediaAssetId,
        file: null,
        background: x.background,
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
            <p className="breadcrumb">محتوا / لندینگ سکشن</p>
            <h1>Landing Section</h1>
            <p>ردیف‌های مستقل شامل برند، کتگوری، ساب‌کتگوری، کالکشن و لینک خارجی.</p>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <SearchToolbar
          placeholder="جستجو در نام لندینگ سکشن"
          onSearch={refreshList}
          actions={
            canEdit ? (
              <Link className="button button--primary" to="/merchandising/landings/new">
                + ایجاد Landing Section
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
    return <p role={error ? 'alert' : 'status'}>{error || 'در حال دریافت Landing Section…'}</p>;
  const current = item;
  const reset = () => {
    setEditingKey(null);
    setTargetType('brand');
    setTargetId('');
    setTargetUrl('');
    setItemOpenInNewTab(true);
    setTargetQuery('');
    setTargetOptions([]);
    setItemTitle('');
    setItemFile(null);
    setItemBackground(emptyLandingItemBackground());
  };
  const addOrEdit = () => {
    if (targetType === 'external') assertLinkTarget(targetUrl, 'external');
    else if (!targetId) throw new Error('لطفاً مقصد آیتم را انتخاب کنید.');
    if (!editingKey && !itemFile) throw new Error('لطفاً برای آیتم تصویر انتخاب کنید.');
    const label =
      targetType === 'external'
        ? targetUrl.trim()
        : (targetOptions.find((x) => x.id === targetId)?.label ?? targetId);
    setBuilder((list) => {
      const value: LandingBuilderItem = {
        key: editingKey ?? crypto.randomUUID(),
        targetType,
        targetId: targetType === 'external' ? null : targetId,
        targetUrl: targetType === 'external' ? targetUrl.trim() : null,
        openInNewTab: targetType === 'external' && itemOpenInNewTab,
        targetLabel: label,
        title: itemTitle,
        background: itemBackground,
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
          <p className="breadcrumb">Landing Section / {id ? 'ویرایش' : 'ایجاد'}</p>
          <h1>{current?.adminName ?? 'ایجاد Landing Section'}</h1>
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
          label={id ? 'ذخیره Landing Section' : 'ایجاد Landing Section'}
          action={async (data) => {
            const written = [] as S['MerchandisingLandingItemWrite'][];
            for (const x of builder) {
              let mediaAssetId = x.mediaAssetId;
              if (x.file) mediaAssetId = await uploadReadyMedia(x.file);
              if (!mediaAssetId) throw new Error('Image required');
              written.push({
                targetType: x.targetType,
                targetId: x.targetId,
                targetUrl: x.targetUrl,
                openInNewTab: x.openInNewTab,
                title: x.title.trim() || null,
                mediaAssetId,
                background: x.background,
              });
            }
            if (!written.length) throw new Error('At least one item required');
            const body = {
              adminName: fieldText(data, 'adminName'),
              displayName: fieldText(data, 'displayName') || null,
              displayStyle,
              ...background,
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
                targetUrl: x.targetUrl,
                openInNewTab: x.openInNewTab,
                targetLabel: x.targetUrl ?? x.targetId ?? 'مقصد انتخاب‌شده',
                title: x.title ?? '',
                mediaAssetId: x.mediaAssetId,
                file: null,
                background: x.background,
              })),
            );
          }}
        >
          <details className="editor-section editor-section--collapsible" open>
            <summary className="editor-section__heading">
              <h2>اطلاعات Landing Section</h2>
            </summary>
            <div className="form-grid">
              <AdminInput
                name="adminName"
                label="عنوان Landing Section در پنل ادمین"
                defaultValue={current?.adminName ?? ''}
              />
              <AdminInput
                name="displayName"
                label="عنوان نمایشی Landing Section سمت کاربر (اختیاری)"
                defaultValue={current?.displayName ?? ''}
                required={false}
              />
            </div>
          </details>
          <details className="editor-section editor-section--collapsible" open>
            <summary className="editor-section__heading">
              <h2>شکل نمایش لندینگ سکشن</h2>
            </summary>
            <label>
              الگوی نمایش آیتم‌ها
              <select
                value={displayStyle}
                onChange={(event) =>
                  setDisplayStyle(
                    event.target.value as S['MerchandisingLandingAdmin']['displayStyle'],
                  )
                }
              >
                <option value="default">کارت‌های تصویری معمولی</option>
                <option value="goal_grid">
                  کارت‌های افقی در شبکهٔ دو ستونه (طبق هدفت خرید کن)
                </option>
                <option value="circle_rail">
                  ردیف اسکرولی با تصویر دایره‌ای (برندها و مکمل‌ها)
                </option>
              </select>
              <small>
                این انتخاب در تمام جاهایی که از این لندینگ استفاده می‌شود اعمال خواهد شد.
              </small>
            </label>
          </details>
          <SectionBackgroundPicker value={background} onChange={setBackground} />
          <details
            id="landing-item-form"
            className="editor-section editor-section--collapsible"
            open
          >
            <summary className="editor-section__heading">
              <h2>{editingKey ? 'ویرایش آیتم' : 'افزودن آیتم'}</h2>
            </summary>
            <div className="form-grid">
              <label>
                نوع آیتم
                <select
                  value={targetType}
                  onChange={(e) => {
                    setTargetType(e.target.value as LandingBuilderItem['targetType']);
                    setTargetId('');
                    setTargetUrl('');
                    setItemOpenInNewTab(e.target.value === 'external');
                    setTargetOptions([]);
                  }}
                >
                  <option value="brand">Brand Page</option>
                  <option value="category">کتگوری</option>
                  <option value="subcategory">ساب‌کتگوری</option>
                  <option value="product_collection">Product Collection</option>
                  <option value="external">لینک خارجی HTTPS</option>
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
            {targetType === 'external' ? (
              <UrlTargetPicker
                allowInternal={false}
                kind="external"
                onKindChange={() => undefined}
                value={targetUrl}
                onValueChange={setTargetUrl}
                openInNewTab={itemOpenInNewTab}
                onOpenInNewTab={setItemOpenInNewTab}
                name="_itemExternalUrl"
              />
            ) : (
              <>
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
                      void searchDynamicTargets(targetType, targetQuery)
                        .then(setTargetOptions)
                        .catch((reason) => setError(errorMessage(reason)))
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
              </>
            )}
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
            <SectionBackgroundPicker
              value={itemBackground}
              onChange={setItemBackground}
              title="پس‌زمینه مستقل این آیتم"
              previewLabel={itemTitle.trim() || 'آیتم لندینگ'}
            />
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
                {editingKey ? 'ثبت ویرایش آیتم' : 'افزودن به Landing Section'}
              </button>
              {editingKey && (
                <button type="button" className="button" onClick={reset}>
                  انصراف
                </button>
              )}
            </div>
          </details>
          <details className="editor-section editor-section--collapsible" open>
            <summary className="editor-section__heading">
              <div>
                <h2>آیتم‌های Landing Section</h2>
                <p>برای تغییر ترتیب، آیتم‌ها را Drag & Drop کنید.</p>
              </div>
            </summary>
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
                      {x.targetType === 'external'
                        ? 'لینک خارجی'
                        : dynamicTargetLabels[x.targetType]}{' '}
                      · {x.file?.name ?? (x.mediaAssetId ? 'تصویر ثبت شده' : 'بدون تصویر')}
                    </small>
                  </span>
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingKey(x.key);
                        setTargetType(x.targetType);
                        setTargetId(x.targetId ?? '');
                        setTargetUrl(x.targetUrl ?? '');
                        setItemOpenInNewTab(x.openInNewTab);
                        setTargetOptions(
                          x.targetId ? [{ id: x.targetId, label: x.targetLabel }] : [],
                        );
                        setItemTitle(x.title);
                        setItemFile(x.file);
                        setItemBackground(x.background);
                        const editor = document.getElementById('landing-item-form');
                        if (editor instanceof HTMLDetailsElement) {
                          editor.open = true;
                          editor.scrollIntoView({ block: 'start' });
                        }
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
          </details>
        </AdminForm>
      )}
      {current && (
        <section className="editor-danger-zone">
          <h2>وضعیت Landing Section</h2>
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
                      body: { reason: 'Landing section approved' },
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
                      body: { reason: 'Landing section retired' },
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
