import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';
import {
  AdminFileInput,
  AdminForm,
  AdminInput,
  StatusBadge,
  errorMessage,
  fieldText,
  operationReason,
  uploadReadyMedia,
} from './AdminUi.js';

type S = components['schemas'];

function slugValue(value: string) {
  const slug = value.trim().replace(/^\/+|\/+$/g, '');
  if (!slug || /[\s/?#]/u.test(slug)) throw new Error('Invalid slug');
  return slug;
}

function slugFromPath(path: string) {
  const value = path.split('/').filter(Boolean).at(-1) ?? '';
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function BrandEditor({ id, capabilities }: { id?: string; capabilities: string[] }) {
  const navigate = useNavigate();
  const editing = Boolean(id);
  const [brand, setBrand] = useState<S['BrandAdmin']>();
  const [route, setRoute] = useState<S['RouteAdmin'] | null>(null);
  const [slugPreview, setSlugPreview] = useState('');
  const [error, setError] = useState('');
  const canManage = capabilities.includes('catalog.brand.manage');
  const canSeo = capabilities.includes('seo.manage');
  const canUpload = capabilities.includes('media.upload') && capabilities.includes('media.manage');

  async function refresh() {
    if (!id) return;
    const value = await api.call('admin.brand.get', { params: { id } });
    setBrand(value);
    try {
      const ownerRoute = await api.call('admin.seo.owner', {
        query: { ownerType: 'brand', ownerId: id },
      });
      setRoute(ownerRoute);
      setSlugPreview(slugFromPath(ownerRoute.path));
    } catch (reason) {
      if (reason instanceof CommerceError && reason.code === 'ResourceNotFound') setRoute(null);
      else throw reason;
    }
  }

  useEffect(() => {
    void refresh().catch((reason) => setError(errorMessage(reason)));
  }, [id]);

  if (editing && !brand)
    return <p role={error ? 'alert' : 'status'}>{error || 'در حال دریافت اطلاعات برند…'}</p>;

  const currentSlug = route ? slugFromPath(route.path) : '';

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">کاتالوگ / برندها</p>
          <h1>{editing ? 'ویرایش برند' : 'ایجاد برند'}</h1>
          <p>اطلاعات برند، لوگو و نشانی عمومی صفحه برند از همین صفحه مدیریت می‌شود.</p>
          {brand && (
            <div className="status-row">
              <StatusBadge status={brand.status} />
            </div>
          )}
        </div>
        <Link className="button" to="/catalog/brands">
          بازگشت به لیست
        </Link>
      </div>

      {error && <p role="alert">{error}</p>}

      {canManage && (
        <AdminForm
          key={brand?.version ?? 'new'}
          label={editing ? 'ذخیره اطلاعات برند' : 'ایجاد برند'}
          action={async (data) => {
            const file = data.get('logo');
            let mediaAssetId = brand?.mediaAssetId ?? null;
            if (file instanceof File && file.size) mediaAssetId = await uploadReadyMedia(file);

            if (!editing) {
              const description = fieldText(data, 'description');
              const created = await api.call('admin.brand.create', {
                body: {
                  name: fieldText(data, 'name'),
                  ...(description ? { description } : {}),
                  ...(mediaAssetId ? { mediaAssetId } : {}),
                },
              });
              const rawSlug = fieldText(data, 'slug');
              if (rawSlug && canSeo) {
                const namespace = (await api.call('admin.seo.namespaces')).items[0];
                if (!namespace) throw new Error('Missing route namespace');
                await api.call('admin.seo.reserve', {
                  body: {
                    ownerType: 'brand',
                    ownerId: created.id,
                    ownerVersion: created.version,
                    namespaceId: namespace.id,
                    path: '/brand/' + slugValue(rawSlug) + '/',
                    reason: operationReason,
                  },
                });
              }
              await navigate('/catalog/brands/' + created.id);
              return;
            }

            const updated = await api.call('admin.brand.update', {
              params: { id: id! },
              version: brand!.version,
              body: {
                name: fieldText(data, 'name'),
                description: fieldText(data, 'description') || null,
                mediaAssetId,
              },
            });
            setBrand(updated);

            const rawSlug = fieldText(data, 'slug');
            if (rawSlug && canSeo) {
              const nextPath = '/brand/' + slugValue(rawSlug) + '/';
              if (!route) {
                const namespace = (await api.call('admin.seo.namespaces')).items[0];
                if (!namespace) throw new Error('Missing route namespace');
                setRoute(
                  await api.call('admin.seo.reserve', {
                    body: {
                      ownerType: 'brand',
                      ownerId: updated.id,
                      ownerVersion: updated.version,
                      namespaceId: namespace.id,
                      path: nextPath,
                      reason: operationReason,
                    },
                  }),
                );
              } else if (slugValue(rawSlug) !== currentSlug) {
                setRoute(
                  await api.call('admin.seo.slug', {
                    params: { id: route.id },
                    version: route.version,
                    body: {
                      ownerVersion: updated.version,
                      newPath: nextPath,
                      reason: operationReason,
                    },
                  }),
                );
              }
            }
          }}
        >
          <details className="editor-section editor-section--collapsible" open>
            <summary className="editor-section__heading">
              <h2>اطلاعات و نشانی برند</h2>
            </summary>
            <div className="form-grid">
              <AdminInput name="name" label="نام برند" defaultValue={brand?.name ?? ''} />
              {canSeo && (
                <label>
                  اسلاگ برند
                  <input
                    name="slug"
                    value={slugPreview}
                    required={false}
                    onChange={(event) => setSlugPreview(event.target.value)}
                  />
                  <small dir="ltr">نشانی عمومی: /brand/{slugPreview.trim() || '<slug>'}/</small>
                </label>
              )}
            </div>
            <label>
              توضیحات صفحه برند
              <textarea
                name="description"
                defaultValue={brand?.description ?? ''}
                maxLength={4000}
              />
            </label>
            {route && (
              <p className="muted" dir="ltr">
                {route.path}
              </p>
            )}
          </details>
          {canUpload && (
            <details className="editor-section editor-section--collapsible">
              <summary className="editor-section__heading">
                <h2>لوگوی برند</h2>
              </summary>
              <AdminFileInput
                name="logo"
                label="لوگوی برند"
                accept="image/png,image/jpeg,image/webp"
              />
              <small>
                {brand?.mediaAssetId
                  ? 'لوگوی فعلی ثبت شده است؛ انتخاب فایل جدید آن را جایگزین می‌کند.'
                  : 'PNG، JPEG یا WebP تا ۱۰ مگابایت.'}
              </small>
            </details>
          )}
        </AdminForm>
      )}

      {brand?.mediaAssetId && canManage && (
        <AdminForm
          label="حذف لوگوی برند"
          action={async () => {
            setBrand(
              await api.call('admin.brand.update', {
                params: { id: brand.id },
                version: brand.version,
                body: { mediaAssetId: null },
              }),
            );
          }}
        >
          <p>ارتباط لوگو با برند حذف می‌شود؛ lifecycle فایل مستقل مدیریت می‌شود.</p>
        </AdminForm>
      )}

      {brand?.status === 'active' && canManage && (
        <AdminForm
          label="غیرفعال و آرشیو کردن برند"
          action={async (data) => {
            setBrand(
              await api.call('admin.brand.archive', {
                params: { id: brand.id },
                version: brand.version,
                body: { reason: fieldText(data, 'reason') },
              }),
            );
          }}
        >
          <AdminInput name="reason" label="دلیل غیرفعال‌سازی" />
          <p className="muted">
            Archive برند را از سطوح عمومی فعال خارج می‌کند اما روابط و تاریخچه را حفظ می‌کند.
          </p>
        </AdminForm>
      )}

      {brand?.status === 'archived' && canManage && (
        <>
          <AdminForm
            label="بازیابی از آرشیو"
            action={async (data) => {
              setBrand(
                await api.call('admin.brand.restore', {
                  params: { id: brand.id },
                  version: brand.version,
                  body: { reason: fieldText(data, 'reason') || 'Restored from Admin' },
                }),
              );
            }}
          >
            <AdminInput name="reason" label="دلیل بازیابی" />
            <p className="muted">برند دوباره فعال می‌شود و محصولات مرتبط مجدداً refresh می‌شوند.</p>
          </AdminForm>
          <AdminForm
            label="حذف دائمی برند"
            action={async (data) => {
              await api.call('admin.brand.delete', {
                params: { id: brand.id },
                version: brand.version,
                body: { reason: fieldText(data, 'reason') },
              });
              await navigate('/catalog/brands');
            }}
          >
            <AdminInput name="reason" label="دلیل حذف دائمی" />
            <p className="muted">
              فقط برند بدون Product، SEO Route، Product Collection یا Home reference قابل حذف دائمی
              است.
            </p>
          </AdminForm>
        </>
      )}
    </>
  );
}
