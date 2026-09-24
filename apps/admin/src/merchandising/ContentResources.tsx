import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { allBanners, allLandings } from './data.js';
import {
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
  const canEdit = capabilities.includes('content.edit');
  const canPublish = capabilities.includes('content.publish');
  const canUpload = capabilities.includes('media.upload') && capabilities.includes('media.manage');

  async function refreshList(search = '') {
    setItems(await allBanners(search));
  }
  async function refreshItem() {
    if (id) setItem(await api.call('admin.banner.get', { params: { id } }));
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
                <th>مسیر مقصد</th>
                <th>آخرین تغییر</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((banner) => {
                const src = previewUrl(banner.media);
                return (
                  <tr key={banner.id}>
                    <td><code>{banner.id.slice(0, 8)}</code></td>
                    <td><b>{banner.adminName}</b><small>{banner.title || 'بدون عنوان نمایشی'}</small></td>
                    <td>
                      {src ? (
                        <img className="table-thumbnail" src={src} alt={banner.altText} loading="lazy" />
                      ) : (
                        <span className="table-thumbnail table-thumbnail--empty">—</span>
                      )}
                    </td>
                    <td><StatusBadge status={banner.status} /></td>
                    <td><code dir="ltr">{banner.targetPath || '—'}</code></td>
                    <td>{dateFa(banner.updatedAt)}</td>
                    <td>
                      <Link className="table-action" to={'/merchandising/banners/' + banner.id}>ویرایش</Link>
                    </td>
                  </tr>
                );
              })}
              {!items.length && (
                <tr><td colSpan={7}><div className="table-empty">بنری پیدا نشد.</div></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </>
    );

  if (id && !item)
    return <p role={error ? 'alert' : 'status'}>{error || 'در حال دریافت بنر…'}</p>;

  const editing = Boolean(id);
  const current = item;

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">بنرها / {editing ? 'ویرایش' : 'ایجاد'}</p>
          <h1>{editing ? current!.adminName : 'ایجاد بنر'}</h1>
          {current && <div className="status-row"><StatusBadge status={current.status} /></div>}
        </div>
        <Link className="button" to="/merchandising/banners">بازگشت به لیست</Link>
      </div>

      {error && <p role="alert">{error}</p>}

      {canEdit && (!current || current.status !== 'archived') && (
        <AdminForm
          key={current?.version ?? 'new-banner'}
          label={editing ? 'ذخیره تغییرات بنر' : 'ایجاد بنر'}
          action={async (data) => {
            const file = data.get('image');
            let mediaAssetId = current?.mediaAssetId ?? null;
            if (file instanceof File && file.size) {
              if (!canUpload) throw new Error('Media permission required');
              mediaAssetId = await uploadReadyMedia(file);
            }
            if (!editing) {
              if (!mediaAssetId) throw new Error('Image required');
              const created = await api.call('admin.banner.create', {
                body: {
                  adminName: fieldText(data, 'adminName'),
                  title: fieldText(data, 'title') || null,
                  altText: fieldText(data, 'altText'),
                  targetPath: fieldText(data, 'targetPath') || null,
                  mediaAssetId,
                },
              });
              await navigate('/merchandising/banners/' + created.id);
              return;
            }
            setItem(
              await api.call('admin.banner.update', {
                params: { id: current!.id },
                version: current!.version,
                body: {
                  adminName: fieldText(data, 'adminName'),
                  title: fieldText(data, 'title') || null,
                  altText: fieldText(data, 'altText'),
                  targetPath: fieldText(data, 'targetPath') || null,
                  mediaAssetId,
                },
              }),
            );
          }}
        >
          <div className="form-grid">
            <AdminInput name="adminName" label="نام داخلی بنر" defaultValue={current?.adminName ?? ''} />
            <AdminInput name="title" label="عنوان نمایشی (اختیاری)" defaultValue={current?.title ?? ''} required={false} />
            <AdminInput name="targetPath" label="مسیر مقصد داخلی (اختیاری)" defaultValue={current?.targetPath ?? ''} required={false} />
            <AdminInput name="altText" label="Alt تصویر" defaultValue={current?.altText ?? ''} />
          </div>
          {canUpload && (
            <label>
              {current?.mediaAssetId ? 'جایگزینی تصویر' : 'تصویر بنر'}
              <input name="image" type="file" accept="image/png,image/jpeg,image/webp" required={!current?.mediaAssetId} />
            </label>
          )}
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
                  setItem(await api.call('admin.banner.activate', {
                    params: { id: current.id },
                    version: current.version,
                    body: { reason: 'Banner approved for merchandising' },
                  }));
                }}
              />
            )}
            {current.status !== 'archived' && canEdit && (
              <AsyncActionButton
                label="آرشیو بنر"
                className="button button--danger"
                confirmText="بنر آرشیو شود؟ اگر در Home منتشرشده استفاده شده باشد عملیات رد می‌شود."
                action={async () => {
                  setItem(await api.call('admin.banner.archive', {
                    params: { id: current.id },
                    version: current.version,
                    body: { reason: 'Banner retired' },
                  }));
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
                    <td><code>{landing.id.slice(0, 8)}</code></td>
                    <td><b>{landing.adminName}</b><small>{landing.title}</small></td>
                    <td>
                      {src ? (
                        <img className="table-thumbnail" src={src} alt={landing.title} loading="lazy" />
                      ) : (
                        <span className="table-thumbnail table-thumbnail--empty">—</span>
                      )}
                    </td>
                    <td><StatusBadge status={landing.status} /></td>
                    <td><code dir="ltr">{landing.targetPath}</code></td>
                    <td>{dateFa(landing.updatedAt)}</td>
                    <td>
                      <Link className="table-action" to={'/merchandising/landings/' + landing.id}>ویرایش</Link>
                    </td>
                  </tr>
                );
              })}
              {!items.length && (
                <tr><td colSpan={7}><div className="table-empty">لندینگی پیدا نشد.</div></td></tr>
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
          {current && <div className="status-row"><StatusBadge status={current.status} /></div>}
        </div>
        <Link className="button" to="/merchandising/landings">بازگشت به لیست</Link>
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
            <AdminInput name="adminName" label="نام داخلی" defaultValue={current?.adminName ?? ''} />
            <AdminInput name="title" label="عنوان نمایشی" defaultValue={current?.title ?? ''} />
            <AdminInput name="subtitle" label="زیرعنوان (اختیاری)" defaultValue={current?.subtitle ?? ''} required={false} />
            <AdminInput name="targetPath" label="مسیر لندینگ" defaultValue={current?.targetPath ?? ''} />
          </div>
          {canUpload && (
            <label>
              تصویر (اختیاری)
              <input name="image" type="file" accept="image/png,image/jpeg,image/webp" />
            </label>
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
                  setItem(await api.call('admin.landing.activate', {
                    params: { id: current.id },
                    version: current.version,
                    body: { reason: 'Landing approved for merchandising' },
                  }));
                }}
              />
            )}
            {current.status !== 'archived' && canEdit && (
              <AsyncActionButton
                label="آرشیو لندینگ"
                className="button button--danger"
                confirmText="لندینگ آرشیو شود؟ اگر در Home منتشرشده استفاده شده باشد عملیات رد می‌شود."
                action={async () => {
                  setItem(await api.call('admin.landing.archive', {
                    params: { id: current.id },
                    version: current.version,
                    body: { reason: 'Landing retired' },
                  }));
                }}
              />
            )}
          </div>
        </section>
      )}
    </>
  );
}
