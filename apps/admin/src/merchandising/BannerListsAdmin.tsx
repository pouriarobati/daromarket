import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { adminMediaUrl } from '../media-url.js';
import {
  AdminForm,
  AdminInput,
  SearchToolbar,
  StatusBadge,
  errorMessage,
  fieldText,
} from './AdminUi.js';
import { allBannerLists, allBanners } from './data.js';

type S = components['schemas'];

function BannerListPreview({
  selected,
  banners,
}: {
  selected: string[];
  banners: S['MerchandisingBannerListItem'][];
}) {
  if (!selected.length)
    return <div className="empty-state">برای پیش‌نمایش حداقل یک بنر انتخاب کنید.</div>;
  return (
    <section className="editor-section">
      <h2>پیش‌نمایش بنر لیست</h2>
      <div className="selection-list">
        {selected.map((id) => {
          const banner = banners.find((item) => item.id === id);
          if (!banner) return null;
          const src = [...(banner.media?.derivatives ?? [])].sort((a, b) => b.width - a.width)[0]
            ?.url;
          return (
            <div className="selection-list__item" key={id}>
              {src ? (
                <img className="table-thumbnail" src={adminMediaUrl(src)} alt={banner.altText} />
              ) : null}
              <span>{banner.title || banner.adminName}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function move(values: string[], index: number, delta: -1 | 1) {
  const target = index + delta;
  if (target < 0 || target >= values.length) return values;
  const next = [...values];
  const [value] = next.splice(index, 1);
  if (!value) return values;
  next.splice(target, 0, value);
  return next;
}

export function BannerListsAdmin({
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
  const [items, setItems] = useState<S['MerchandisingBannerListAdmin'][]>([]);
  const [value, setValue] = useState<S['MerchandisingBannerListAdmin']>();
  const [banners, setBanners] = useState<S['MerchandisingBannerListItem'][]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    void Promise.all([
      allBanners(),
      id ? api.call('admin.bannerList.get', { params: { id } }) : Promise.resolve(null),
    ])
      .then(([bannerItems, current]) => {
        setBanners(bannerItems);
        if (current) {
          setValue(current);
          setSelected(current.bannerIds);
        }
      })
      .catch((reason) => setError(errorMessage(reason)));
    if (!id && !create)
      void allBannerLists().then(setItems, (reason) => setError(errorMessage(reason)));
  }, [id, create]);

  if (!id && !create)
    return (
      <>
        <div className="page-header">
          <div>
            <p className="breadcrumb">محتوا / بنر لیست‌ها</p>
            <h1>بنر لیست‌ها</h1>
            <p>لیست‌های مرتب‌شده بنر که به‌عنوان یک سکشن مستقل در قالب هوم‌پیج استفاده می‌شوند.</p>
          </div>
          {canEdit && (
            <Link className="button button--primary" to="/merchandising/banner-lists/new">
              + ایجاد بنر لیست
            </Link>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        <SearchToolbar
          placeholder="جستجو در نام بنر لیست"
          onSearch={async (q) => setItems(await allBannerLists(q))}
        />
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>نام داخلی</th>
                <th>نام نمایشی</th>
                <th>تعداد بنر</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <b>{item.adminName}</b>
                  </td>
                  <td>{item.displayName ?? '—'}</td>
                  <td>{item.bannerIds.length}</td>
                  <td>
                    <StatusBadge status={item.status} />
                  </td>
                  <td>
                    <Link className="table-action" to={'/merchandising/banner-lists/' + item.id}>
                      ویرایش
                    </Link>
                  </td>
                </tr>
              ))}
              {!items.length && (
                <tr>
                  <td colSpan={5} className="table-empty">
                    بنر لیستی وجود ندارد.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </>
    );

  const activeBanners = banners.filter((banner) => banner.status === 'active');
  const labels = new Map(banners.map((banner) => [banner.id, banner.adminName]));

  if (create)
    return (
      <>
        <div className="page-header">
          <div>
            <p className="breadcrumb">
              <Link to="/merchandising/banner-lists">بنر لیست‌ها</Link> / ایجاد
            </p>
            <h1>ایجاد بنر لیست</h1>
            <p>بنرهای Active را انتخاب و ترتیب نمایش آن‌ها را مشخص کنید.</p>
          </div>
          <Link className="button" to="/merchandising/banner-lists">
            بازگشت به لیست
          </Link>
        </div>
        {error && <p role="alert">{error}</p>}
        <AdminForm
          label="ایجاد بنر لیست"
          action={async (data) => {
            const created = await api.call('admin.bannerList.create', {
              body: {
                adminName: fieldText(data, 'adminName'),
                displayName: fieldText(data, 'displayName') || null,
                bannerIds: selected,
              },
            });
            await navigate('/merchandising/banner-lists/' + created.id);
          }}
        >
          <div className="form-grid">
            <AdminInput name="adminName" label="نام در پنل ادمین" />
            <AdminInput name="displayName" label="نام نمایشی (اختیاری)" required={false} />
          </div>
          <label>
            افزودن بنر
            <select
              defaultValue=""
              onChange={(event) => {
                const id = event.target.value;
                if (id && !selected.includes(id)) setSelected((current) => [...current, id]);
                event.target.value = '';
              }}
            >
              <option value="">انتخاب کنید</option>
              {activeBanners
                .filter((banner) => !selected.includes(banner.id))
                .map((banner) => (
                  <option key={banner.id} value={banner.id}>
                    {banner.adminName}
                  </option>
                ))}
            </select>
          </label>
          <div className="selection-list">
            {selected.map((bannerId, index) => (
              <div className="selection-list__item" key={bannerId}>
                <span>{labels.get(bannerId) ?? bannerId}</span>
                <div>
                  <button
                    type="button"
                    aria-label={`انتقال «${labels.get(bannerId) ?? bannerId}» به بالا`}
                    onClick={() => setSelected((v) => move(v, index, -1))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`انتقال «${labels.get(bannerId) ?? bannerId}» به پایین`}
                    onClick={() => setSelected((v) => move(v, index, 1))}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label={`حذف «${labels.get(bannerId) ?? bannerId}»`}
                    onClick={() => setSelected((v) => v.filter((id) => id !== bannerId))}
                  >
                    حذف
                  </button>
                </div>
              </div>
            ))}
          </div>
        </AdminForm>
        <BannerListPreview selected={selected} banners={banners} />
      </>
    );

  if (!value) return <p role={error ? 'alert' : 'status'}>{error || 'در حال دریافت بنر لیست…'}</p>;

  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">
            <Link to="/merchandising/banner-lists">بنر لیست‌ها</Link> / ویرایش
          </p>
          <h1>{value.adminName}</h1>
          <p>ترتیب بنرها و lifecycle این لیست را مدیریت کنید.</p>
        </div>
        <Link className="button" to="/merchandising/banner-lists">
          بازگشت به لیست
        </Link>
      </div>
      {error && <p role="alert">{error}</p>}
      <StatusBadge status={value.status} />
      {canEdit && value.status !== 'archived' && (
        <AdminForm
          label="ذخیره بنر لیست"
          action={async (data) => {
            const updated = await api.call('admin.bannerList.update', {
              params: { id: value.id },
              version: value.version,
              body: {
                adminName: fieldText(data, 'adminName'),
                displayName: fieldText(data, 'displayName') || null,
                bannerIds: selected,
              },
            });
            setValue(updated);
            setSelected(updated.bannerIds);
          }}
        >
          <div className="form-grid">
            <AdminInput name="adminName" label="نام در پنل ادمین" defaultValue={value.adminName} />
            <AdminInput
              name="displayName"
              label="نام نمایشی"
              defaultValue={value.displayName ?? ''}
              required={false}
            />
          </div>
          <label>
            افزودن بنر
            <select
              defaultValue=""
              onChange={(event) => {
                const bannerId = event.target.value;
                if (bannerId && !selected.includes(bannerId))
                  setSelected((current) => [...current, bannerId]);
                event.target.value = '';
              }}
            >
              <option value="">انتخاب کنید</option>
              {activeBanners
                .filter((banner) => !selected.includes(banner.id))
                .map((banner) => (
                  <option key={banner.id} value={banner.id}>
                    {banner.adminName}
                  </option>
                ))}
            </select>
          </label>
          <div className="selection-list">
            {selected.map((bannerId, index) => (
              <div className="selection-list__item" key={bannerId}>
                <span>{labels.get(bannerId) ?? bannerId}</span>
                <div>
                  <button
                    type="button"
                    aria-label={`انتقال «${labels.get(bannerId) ?? bannerId}» به بالا`}
                    onClick={() => setSelected((v) => move(v, index, -1))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`انتقال «${labels.get(bannerId) ?? bannerId}» به پایین`}
                    onClick={() => setSelected((v) => move(v, index, 1))}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label={`حذف «${labels.get(bannerId) ?? bannerId}»`}
                    onClick={() => setSelected((v) => v.filter((id) => id !== bannerId))}
                  >
                    حذف
                  </button>
                </div>
              </div>
            ))}
          </div>
        </AdminForm>
      )}
      <BannerListPreview selected={selected} banners={banners} />
      {value.status === 'draft' && canPublish && (
        <AdminForm
          label="فعال کردن بنر لیست"
          action={async (data) =>
            setValue(
              await api.call('admin.bannerList.activate', {
                params: { id: value.id },
                version: value.version,
                body: { reason: fieldText(data, 'reason') },
              }),
            )
          }
        >
          <AdminInput name="reason" label="دلیل فعال‌سازی" defaultValue="Ready for homepage" />
        </AdminForm>
      )}
      {value.status !== 'archived' && canEdit && (
        <AdminForm
          label="آرشیو بنر لیست"
          action={async (data) =>
            setValue(
              await api.call('admin.bannerList.archive', {
                params: { id: value.id },
                version: value.version,
                body: { reason: fieldText(data, 'reason') },
              }),
            )
          }
        >
          <AdminInput name="reason" label="دلیل آرشیو" />
        </AdminForm>
      )}
    </>
  );
}
