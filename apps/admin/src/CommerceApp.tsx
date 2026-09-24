import { useEffect, useState, useId, type FormEvent, type ReactNode } from 'react';
import { Link, useParams, useNavigate } from 'react-router';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from './api.js';
type S = components['schemas'];
const reason = 'Staff catalog maintenance';
export function ActionForm({
  label,
  children,
  action,
}: {
  label: string;
  children: ReactNode;
  action: (data: FormData) => Promise<void>;
}) {
  const statusId = useId();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    try {
      await action(data);
      setMessage('ذخیره شد');
    } catch (e) {
      setMessage(
        e instanceof CommerceError ? errorText(e) : 'ارتباط برقرار نشد؛ دوباره تلاش کنید.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(e) => void submit(e)}
      aria-label={label}
      aria-describedby={statusId}
      aria-busy={busy}
    >
      <fieldset disabled={busy}>
        <legend>{label}</legend>
        {children}
        <button type="submit">{busy ? 'در حال انجام…' : label}</button>
      </fieldset>
      <p id={statusId} role="status">
        {message}
      </p>
    </form>
  );
}
function errorText(error: CommerceError) {
  return (
    (
      {
        AuthenticationRequired: 'نشست معتبر نیست. دوباره وارد شوید.',
        PermissionDenied: 'اجازه انجام این کار را ندارید.',
        PreconditionFailed: 'اطلاعات تغییر کرده است. صفحه را تازه کنید.',
        Conflict: 'این تغییر با اطلاعات موجود سازگار نیست.',
        PublishNotReady: 'شرایط انتشار کامل نیست؛ نتیجه بررسی را ببینید.',
        ValidationError: 'اطلاعات وارد شده معتبر نیست.',
        RateLimited: 'تعداد درخواست زیاد است؛ کمی صبر کنید.',
      } as Record<string, string>
    )[error.code] ?? 'انجام درخواست ممکن نشد. شناسه پیگیری: ' + error.requestId
  );
}
function text(data: FormData, key: string) {
  const value = data.get(key);
  return typeof value === 'string' ? value.trim() : '';
}
export function Field({
  name,
  label,
  type = 'text',
  value,
  required = true,
}: {
  name: string;
  label: string;
  type?: string;
  value?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        maxLength={type === 'password' ? 1024 : 1000}
      />
    </label>
  );
}
export function CommerceApp() {
  const [session, setSession] = useState<S['SessionView'] | null | undefined>(undefined),
    [challenge, setChallenge] = useState<string | null>(null),
    [failure, setFailure] = useState('');
  const { id } = useParams();
  useEffect(() => {
    void api.call('admin.identity.session').then(
      async (s) => {
        await api.csrf();
        setSession(s);
      },
      () => setSession(null),
    );
  }, []);
  if (session === undefined)
    return (
      <main>
        <h1>Daromarket Admin</h1>
        <p role="status">در حال بررسی نشست…</p>
      </main>
    );
  if (!session)
    return (
      <main>
        <h1>Daromarket Admin</h1>
        <p>ورود کارکنان</p>
        {!challenge ? (
          <ActionForm
            label="ادامه ورود"
            action={async (data) => {
              await api.csrf();
              const r = await api.call('admin.identity.challenge', {
                body: {
                  identifier: text(data, 'identifier'),
                  password:
                    typeof data.get('password') === 'string'
                      ? (data.get('password') as string)
                      : '',
                },
              });
              if (r.nextAction === 'complete_password_login') {
                const s = await api.call('admin.identity.verify', {
                  body: { challengeId: r.challengeId },
                });
                await api.csrf();
                setSession(s);
                setChallenge(null);
              } else setChallenge(r.challengeId);
            }}
          >
            <Field name="identifier" label="شناسه کاربری" />
            <label>
              گذرواژه
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={1024}
              />
            </label>
          </ActionForm>
        ) : (
          <ActionForm
            label="تأیید کد"
            action={async (data) => {
              const s = await api.call('admin.identity.verify', {
                body: { challengeId: challenge, totp: text(data, 'totp') },
              });
              await api.csrf();
              setSession(s);
            }}
          >
            <label>
              کد یک‌بارمصرف
              <input
                name="totp"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                required
                maxLength={6}
              />
            </label>
          </ActionForm>
        )}
      </main>
    );
  return (
    <>
      <header>
        <h1>Daromarket Admin</h1>
        <nav aria-label="مدیریت">
          <Link to="/">کاتالوگ</Link>
          <button
            onClick={() =>
              void api.call('admin.identity.logout', { body: {} }).then(
                () => {
                  setSession(null);
                  setChallenge(null);
                },
                () => setFailure('خروج انجام نشد؛ دوباره تلاش کنید.'),
              )
            }
          >
            خروج
          </button>
        </nav>
        {failure && <p role="alert">{failure}</p>}
      </header>
      <main>
        {id ? (
          <ProductEditor key={id} id={id} capabilities={session.capabilities} />
        ) : (
          <Catalog capabilities={session.capabilities} />
        )}
      </main>
    </>
  );
}
function Catalog({ capabilities: caps }: { capabilities: string[] }) {
  const navigate = useNavigate();
  const [brands, setBrands] = useState<S['BrandAdmin'][]>([]),
    [categories, setCategories] = useState<S['CategoryAdmin'][]>([]),
    [products, setProducts] = useState<S['ProductAdmin'][]>([]),
    [structure, setStructure] = useState(''),
    [error, setError] = useState(''),
    [search, setSearch] = useState(''),
    [next, setNext] = useState<string | null>(null);
  const can = (c: string) => caps.includes(c);
  async function browse(q = search, cursor?: string) {
    const result = await api.call('admin.product.list', {
      query: { q, limit: 25, ...(cursor ? { cursor } : {}) },
    });
    setProducts(result.items);
    setNext(result.pageInfo.nextCursor);
    setSearch(q);
  }
  async function refresh() {
    if (can('catalog.brand.read')) {
      const items = (await api.call('admin.brand.list', { query: { limit: 100 } })).items;
      setBrands((previous) => [
        ...items,
        ...previous.filter((b) => !items.some((i) => i.id === b.id)),
      ]);
    }
    if (can('catalog.category.read')) {
      const r = await api.request('admin.category.list', { query: { limit: 100 } });
      setCategories(r.body.items);
      setStructure(r.headers.get('x-owner-version') ?? '');
    }
    if (can('catalog.product.read')) await browse();
  }
  useEffect(() => {
    void refresh().catch(() => setError('دریافت کاتالوگ انجام نشد.'));
  }, []);
  return (
    <>
      <h2>کاتالوگ</h2>
      {error && <p role="alert">{error}</p>}
      <section>
        <h3>محصولات</h3>
        {can('catalog.product.read') && (
          <ActionForm
            label="جستجوی محصولات"
            action={async (d) => {
              await browse(text(d, 'q'));
            }}
          >
            <Field name="q" label="عنوان برای جستجو" required={false} />
          </ActionForm>
        )}
        {products.length ? (
          <ul>
            {products.map((p) => (
              <li key={p.id}>
                <Link to={'/products/' + p.id}>{p.title}</Link> <span>{p.status}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>محصولی برای نمایش وجود ندارد.</p>
        )}
        {next && (
          <button
            onClick={() =>
              void browse(search, next).catch(() => setError('دریافت صفحه بعد انجام نشد.'))
            }
          >
            صفحه بعد
          </button>
        )}
        {can('catalog.product.create') && (
          <ActionForm
            label="ایجاد محصول"
            action={async (d) => {
              const brand = text(d, 'brand'),
                category = text(d, 'category');
              const created = await api.call('admin.product.create', {
                body: {
                  title: text(d, 'title'),
                  ...(brand ? { brandId: brand } : {}),
                  ...(category ? { categoryIds: [category], primaryCategoryId: category } : {}),
                },
              });
              await navigate('/products/' + created.id);
            }}
          >
            <Field name="title" label="عنوان محصول" />
            <label>
              برند
              <select name="brand">
                <option value="">بدون برند</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              دسته‌بندی
              <select name="category">
                <option value="">بعداً انتخاب می‌کنم</option>
                {categories
                  .filter((c) => c.status === 'active')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
          </ActionForm>
        )}
      </section>
      {can('catalog.brand.manage') && (
        <details>
          <summary>برندها</summary>
          <ActionForm
            label="جستجوی برندها"
            action={async (d) =>
              setBrands(
                (await api.call('admin.brand.list', { query: { q: text(d, 'q'), limit: 100 } }))
                  .items,
              )
            }
          >
            <Field name="q" label="نام برند برای جستجو" required={false} />
          </ActionForm>
          <ul>
            {brands.map((b) => (
              <li key={b.id}>{b.name}</li>
            ))}
          </ul>
          <ActionForm
            label="ایجاد برند"
            action={async (d) => {
              const created = await api.call('admin.brand.create', {
                body: { name: text(d, 'name') },
              });
              await refresh();
              setBrands((previous) => [...previous.filter((b) => b.id !== created.id), created]);
            }}
          >
            <Field name="name" label="نام برند" />
          </ActionForm>
        </details>
      )}
      {can('catalog.category.manage') && (
        <details>
          <summary>دسته‌بندی‌ها</summary>
          <ActionForm
            label="جستجوی دسته‌بندی‌ها"
            action={async (d) =>
              setCategories(
                (await api.call('admin.category.list', { query: { q: text(d, 'q'), limit: 100 } }))
                  .items,
              )
            }
          >
            <Field name="q" label="نام دسته‌بندی برای جستجو" required={false} />
          </ActionForm>
          <ul>
            {categories.map((c) => (
              <li key={c.id}>
                {c.name} — {c.status}
              </li>
            ))}
          </ul>
          <ActionForm
            label="ایجاد دسته‌بندی"
            action={async (d) => {
              const parent = text(d, 'parent');
              const c = await api.call('admin.category.create', {
                body: {
                  name: text(d, 'name'),
                  expectedStructureVersion: structure,
                  ...(parent ? { parentId: parent } : {}),
                },
              });
              await refresh();
              if (can('seo.manage') && can('seo.read')) {
                const ns = (await api.call('admin.seo.namespaces')).items[0]!;
                await api.call('admin.seo.reserve', {
                  body: {
                    ownerType: 'category',
                    ownerId: c.id,
                    ownerVersion: c.version,
                    namespaceId: ns.id,
                    path: '/product-category/' + text(d, 'slug') + '/',
                    reason,
                  },
                });
                await api.call('admin.category.activate', {
                  params: { id: c.id },
                  version: c.version,
                  body: { reason },
                });
                await refresh();
              }
              const current = await api.call('admin.category.get', { params: { id: c.id } });
              setCategories((previous) => [
                ...previous.filter((item) => item.id !== current.id),
                current,
              ]);
            }}
          >
            <Field name="name" label="نام دسته‌بندی" />
            <label>
              دسته والد
              <select name="parent">
                <option value="">ریشه</option>
                {categories
                  .filter((c) => c.status === 'active')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
            {can('seo.manage') && <Field name="slug" label="نامک دسته‌بندی" />}
          </ActionForm>
        </details>
      )}
    </>
  );
}
function ProductEditor({ id, capabilities: caps }: { id: string; capabilities: string[] }) {
  const [product, setProduct] = useState<S['ProductAdmin']>(),
    [skus, setSkus] = useState<S['SkuAdmin'][]>([]),
    [readiness, setReadiness] = useState<S['Readiness']>(),
    [media, setMedia] = useState<S['MediaUsage'][]>([]),
    [route, setRoute] = useState<S['RouteAdmin'] | null>(null),
    [metadata, setMetadata] = useState<S['MetadataAdmin']>(),
    [error, setError] = useState(''),
    [categories, setCategories] = useState<S['CategoryAdmin'][]>([]),
    [pending, setPending] = useState<{ id: string; alt: string; state: string } | null>(null);
  const can = (c: string) => caps.includes(c),
    params = { id };
  async function refresh() {
    setProduct(await api.call('admin.product.get', { params }));
    if (can('catalog.category.read'))
      setCategories((await api.call('admin.category.list', { query: { limit: 100 } })).items);
    setSkus((await api.call('admin.sku.list', { params })).items);
    setReadiness(await api.call('admin.product.readiness', { params }));
    if (can('media.read')) setMedia((await api.call('admin.product.media.list', { params })).items);
    if (can('seo.read'))
      try {
        const r = await api.call('admin.seo.owner', {
          query: { ownerType: 'product', ownerId: id },
        });
        setRoute(r);
        setMetadata(await api.call('admin.seo.metadata.get', { params: { id: r.id } }));
      } catch (e) {
        if (e instanceof CommerceError && e.status === 404) setRoute(null);
        else throw e;
      }
  }
  useEffect(() => {
    void refresh().catch(() => setError('دریافت محصول انجام نشد.'));
  }, [id]);
  if (!product) return <p role="status">{error || 'دریافت محصول…'}</p>;
  return (
    <>
      <h2>{product.title}</h2>
      <p>وضعیت: {product.status}</p>
      <button onClick={() => void refresh().catch(() => setError('تازه‌سازی انجام نشد.'))}>
        تازه‌سازی
      </button>
      {error && <p role="alert">{error}</p>}
      {can('catalog.product.update') && (
        <ActionForm
          label="ذخیره محصول"
          action={async (d) => {
            await api.call('admin.product.update', {
              params,
              version: product.version,
              body: { title: text(d, 'title'), shortDescription: text(d, 'description') },
            });
            await refresh();
          }}
        >
          <Field name="title" label="عنوان محصول" value={product.title} />
          <label>
            توضیح کوتاه
            <textarea
              name="description"
              defaultValue={product.shortDescription ?? ''}
              maxLength={4000}
            />
          </label>
        </ActionForm>
      )}
      {can('catalog.product.update') && can('catalog.category.read') && (
        <details>
          <summary>تغییر دسته‌بندی</summary>
          <ActionForm
            label="یافتن دسته‌بندی"
            action={async (d) =>
              setCategories(
                (await api.call('admin.category.list', { query: { q: text(d, 'q'), limit: 100 } }))
                  .items,
              )
            }
          >
            <Field name="q" label="نام دسته برای جستجو" required={false} />
          </ActionForm>
          <ActionForm
            label="ذخیره دسته‌بندی اصلی"
            action={async (d) => {
              const category = text(d, 'category');
              await api.call('admin.product.update', {
                params,
                version: product.version,
                body: {
                  categoryIds: category ? [category] : [],
                  primaryCategoryId: category || null,
                },
              });
              await refresh();
            }}
          >
            <label>
              دسته‌بندی اصلی
              <select name="category" defaultValue={product.primaryCategoryId ?? ''}>
                <option value="">بدون دسته‌بندی</option>
                {categories
                  .filter((c) => c.status === 'active')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
          </ActionForm>
        </details>
      )}
      <section>
        <h3>واحدهای کالا</h3>
        {skus.map((sku) => (
          <SkuEditor key={sku.id} sku={sku} caps={caps} refresh={refresh} />
        ))}
        {can('catalog.sku.manage') && !skus.length && (
          <ActionForm
            label="ایجاد SKU"
            action={async (d) => {
              await api.call('admin.sku.create', {
                params,
                version: product.version,
                body: { code: text(d, 'code'), options: [] },
              });
              await refresh();
            }}
          >
            <Field name="code" label="کد یکتای SKU" />
          </ActionForm>
        )}
      </section>
      <details open>
        <summary>تصاویر محصول</summary>
        <ul>
          {media.map((m) => (
            <li key={m.id}>
              {m.media.derivatives[0] && (
                <img
                  className="media-preview"
                  src={new URL(m.media.derivatives[0].url).pathname}
                  width={m.media.derivatives[0].width}
                  height={m.media.derivatives[0].height}
                  alt={m.alt}
                />
              )}
              {m.alt || 'تصویر بدون متن جایگزین'} {m.isPrimary ? '(اصلی)' : ''}
              {can('catalog.product.update') && can('media.manage') && (
                <>
                  <ActionForm
                    label="ذخیره متن جایگزین"
                    action={async (d) => {
                      await api.call('admin.product.media.update', {
                        params: { id, usageId: m.id },
                        version: product.version,
                        body: { alt: text(d, 'alt') },
                      });
                      await refresh();
                    }}
                  >
                    <Field name="alt" label="متن جایگزین" value={m.alt} />
                  </ActionForm>
                  {m.position > 0 && (
                    <ActionForm
                      label="انتقال تصویر به بالا"
                      action={async () => {
                        const ids = media.map((item) => item.id),
                          index = ids.indexOf(m.id);
                        [ids[index - 1], ids[index]] = [ids[index]!, ids[index - 1]!];
                        await api.call('admin.product.media.reorder', {
                          params,
                          version: product.version,
                          body: { orderedUsageIds: ids },
                        });
                        await refresh();
                      }}
                    >
                      <span>ترتیب نمایش تصاویر</span>
                    </ActionForm>
                  )}
                  <ActionForm
                    label="انتخاب تصویر اصلی"
                    action={async () => {
                      await api.call('admin.product.media.primary', {
                        params: { id, usageId: m.id },
                        version: product.version,
                        body: {},
                      });
                      await refresh();
                    }}
                  >
                    <span>{m.position + 1}</span>
                  </ActionForm>
                  <ActionForm
                    label="حذف ارتباط تصویر"
                    action={async () => {
                      await api.call('admin.product.media.detach', {
                        params: { id, usageId: m.id },
                        version: product.version,
                        body: { reason },
                      });
                      await refresh();
                    }}
                  >
                    <span>فایل به‌صورت خودکار حذف نمی‌شود.</span>
                  </ActionForm>
                </>
              )}
            </li>
          ))}
        </ul>
        {can('media.upload') && can('media.manage') && can('catalog.product.update') && (
          <ActionForm
            label="بارگذاری تصویر"
            action={async (d) => {
              const file = d.get('image');
              if (!(file instanceof File) || !file.size) throw new Error('File required');
              if (
                !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
                file.size > 10485760
              )
                throw new CommerceError(400, 'ValidationError', '');
              const upload = await api.call('admin.media.authorize', {
                body: {
                  filename: file.name,
                  contentType: file.type as 'image/png' | 'image/jpeg' | 'image/webp',
                  sizeBytes: file.size,
                },
              });
              setPending({ id: upload.assetId, alt: text(d, 'alt'), state: 'upload_pending' });
              const receipt = await api.upload(upload.uploadUrl, file);
              await api.call('admin.media.finalize', {
                params: { id: upload.assetId },
                body: { uploadIntentId: upload.uploadIntentId, ...receipt },
              });
              const deadline = Date.now() + 60000;
              let asset: S['MediaAdmin'];
              do {
                asset = await api.call('admin.media.get', { params: { id: upload.assetId } });
                setPending({ id: upload.assetId, alt: text(d, 'alt'), state: asset.state });
                if (asset.state === 'failed') throw new Error('Processing failed');
                if (asset.state === 'ready') break;
                await new Promise((r) => setTimeout(r, 500));
              } while (Date.now() < deadline);
              if (asset.state !== 'ready') throw new Error('Processing pending');
              const current = await api.call('admin.product.get', { params });
              await api.call('admin.product.media.attach', {
                params,
                version: current.version,
                body: { assetId: asset.id, alt: text(d, 'alt') },
              });
              await refresh();
              setPending(null);
            }}
          >
            <label>
              فایل تصویر
              <input type="file" name="image" accept="image/png,image/jpeg,image/webp" required />
            </label>
            <Field name="alt" label="متن جایگزین تصویر" />
          </ActionForm>
        )}
        {pending && (
          <>
            <p role="status">
              وضعیت تصویر:{' '}
              {(
                {
                  upload_pending: 'در انتظار دریافت فایل',
                  quarantined: 'در صف پردازش',
                  processing: 'در حال پردازش',
                  ready: 'آماده اتصال',
                  failed: 'پردازش ناموفق؛ فایل معتبر دیگری بارگذاری کنید.',
                } as Record<string, string>
              )[pending.state] ?? pending.state}
            </p>
            <ActionForm
              label="بررسی و اتصال تصویر"
              action={async () => {
                const asset = await api.call('admin.media.get', { params: { id: pending.id } });
                setPending({ ...pending, state: asset.state });
                if (asset.state !== 'ready') throw new CommerceError(409, 'MediaNotReady', '');
                const current = await api.call('admin.product.get', { params });
                await api.call('admin.product.media.attach', {
                  params,
                  version: current.version,
                  body: { assetId: asset.id, alt: pending.alt },
                });
                await refresh();
                setPending(null);
              }}
            >
              <span>اگر پردازش زمان بیشتری نیاز داشت، دوباره بررسی کنید.</span>
            </ActionForm>
          </>
        )}
      </details>
      {can('seo.manage') && (
        <details open>
          <summary>نشانی و سئو</summary>
          {!route ? (
            <ActionForm
              label="ثبت نشانی محصول"
              action={async (d) => {
                const ns = (await api.call('admin.seo.namespaces')).items[0]!;
                await api.call('admin.seo.reserve', {
                  body: {
                    ownerType: 'product',
                    ownerId: id,
                    ownerVersion: product.version,
                    namespaceId: ns.id,
                    path: '/product/' + text(d, 'slug') + '/',
                    reason,
                  },
                });
                await refresh();
              }}
            >
              <Field name="slug" label="نامک محصول" />
            </ActionForm>
          ) : (
            <>
              <p dir="ltr">{route.path}</p>
              {metadata && (
                <ActionForm
                  label="ذخیره سئو"
                  action={async (d) => {
                    await api.call('admin.seo.metadata.update', {
                      params: { id: route.id },
                      version: metadata.metadataVersion,
                      body: {
                        title: text(d, 'seoTitle') || null,
                        description: text(d, 'seoDescription') || null,
                        indexable: d.get('indexable') === 'on',
                        canonicalMode: 'self',
                        reason,
                      },
                    });
                    await refresh();
                  }}
                >
                  <Field
                    name="seoTitle"
                    label="عنوان سئو"
                    value={metadata.title}
                    required={false}
                  />
                  <Field
                    name="seoDescription"
                    label="توضیحات سئو"
                    value={metadata.description}
                    required={false}
                  />
                  <label>
                    <input type="checkbox" name="indexable" defaultChecked={metadata.indexable} />
                    اجازه نمایه‌سازی
                  </label>
                </ActionForm>
              )}
            </>
          )}
        </details>
      )}
      <section>
        <h3>آمادگی انتشار</h3>
        {readiness && (
          <>
            <p>{readiness.ready ? 'آماده انتشار' : 'نیازمند تکمیل اطلاعات'}</p>
            <ul>
              {readiness.blockingIssues.map((issue) => (
                <li key={issue.code}>{issue.message}</li>
              ))}
              {readiness.warnings.map((issue) => (
                <li key={issue.code}>{issue.message}</li>
              ))}
            </ul>
          </>
        )}
        {can('catalog.product.publish') && (
          <>
            <ActionForm
              label="ثبت وضعیت مجاز بودن فروش"
              action={async (d) => {
                await api.call('admin.product.eligibility', {
                  params,
                  version: product.version,
                  body: {
                    status: text(d, 'eligibility') as S['SaleEligibilityChange']['status'],
                    reason: text(d, 'reason'),
                    policyReference: text(d, 'policy'),
                  },
                });
                await refresh();
              }}
            >
              <label>
                وضعیت
                <select name="eligibility" defaultValue={product.saleEligibilityStatus}>
                  <option value="pending_review">در انتظار بررسی</option>
                  <option value="approved">تأیید شده</option>
                  <option value="restricted">محدود</option>
                  <option value="rejected">رد شده</option>
                </select>
              </label>
              <Field name="reason" label="دلیل تصمیم" />
              <Field name="policy" label="مرجع تصمیم" />
            </ActionForm>
            {product.status !== 'published' && (
              <ActionForm
                label="انتشار محصول"
                action={async () => {
                  await api.call('admin.product.publish', {
                    params,
                    version: product.version,
                    body: { policyVersion: 'product-publish-v1', reason },
                  });
                  await refresh();
                }}
              >
                <p>شرایط انتشار در سرور دوباره بررسی می‌شود.</p>
              </ActionForm>
            )}
          </>
        )}
        {product.status === 'published' && can('catalog.product.unpublish') && (
          <ActionForm
            label="توقف انتشار"
            action={async () => {
              await api.call('admin.product.unpublish', {
                params,
                version: product.version,
                body: { reason },
              });
              await refresh();
            }}
          >
            <p>محصول از صفحات عمومی خارج می‌شود.</p>
          </ActionForm>
        )}
      </section>
    </>
  );
}
function SkuEditor({
  sku,
  caps,
  refresh,
}: {
  sku: S['SkuAdmin'];
  caps: string[];
  refresh: () => Promise<void>;
}) {
  const [price, setPrice] = useState<S['PriceCurrent']>(),
    [account, setAccount] = useState<S['InventoryBalance']>(),
    [error, setError] = useState('');
  const can = (c: string) => caps.includes(c);
  async function facts() {
    if (can('pricing.read'))
      setPrice(await api.call('admin.price.current', { params: { id: sku.id } }));
    if (can('inventory.read'))
      setAccount((await api.call('admin.inventory.read', { params: { id: sku.id } })).items[0]);
  }
  useEffect(() => {
    void facts().catch(() => setError('دریافت قیمت و موجودی انجام نشد.'));
  }, [sku.id]);
  return (
    <article>
      <h4>
        <bdi dir="ltr">{sku.code}</bdi>
      </h4>
      {error && <p role="alert">{error}</p>}
      <p>{sku.status}</p>
      {can('catalog.sku.manage') && (
        <ActionForm
          label={sku.status === 'enabled' ? 'غیرفعال کردن SKU' : 'فعال کردن SKU'}
          action={async () => {
            await api.call(sku.status === 'enabled' ? 'admin.sku.disable' : 'admin.sku.enable', {
              params: { id: sku.id },
              version: sku.version,
              body: { reason },
            });
            await refresh();
          }}
        >
          <span>وضعیت واحد کالا</span>
        </ActionForm>
      )}
      {can('pricing.read') && <p>قیمت پایه (ریال): {price?.selling?.minor ?? 'تعیین نشده'}</p>}
      {can('pricing.read') && price?.timelineId && (
        <History
          key={'price' + price.version}
          title="تاریخچه قیمت"
          load={async (cursor) => {
            const page = await api.call('admin.price.history', {
              params: { id: price.timelineId! },
              query: { limit: 10, ...(cursor ? { cursor } : {}) },
            });
            return {
              next: page.pageInfo.nextCursor,
              items: page.items.map((r) => ({
                id: r.id,
                label: new Date(r.recordedAt).toLocaleString('fa-IR'),
                detail:
                  r.periods.map((p) => p.selling.minor + ' ریال').join('، ') + ' — ' + r.reason,
              })),
            };
          }}
        />
      )}
      {can('pricing.change') && (
        <ActionForm
          label="ثبت قیمت"
          action={async (d) => {
            const policy = await api.call('admin.pricing.policy');
            const current = await api.call('admin.price.current', { params: { id: sku.id } });
            const body: S['PriceTimelineWrite'] = {
              moneyUnitId: policy.moneyUnitId,
              financePolicyVersion: policy.financePolicyVersion,
              periods: [
                {
                  validFrom: new Date(Date.now() - 1000).toISOString(),
                  selling: { amount: text(d, 'amount'), unit: 'toman' },
                },
              ],
              reason: text(d, 'reason'),
            };
            if (current.timelineId)
              await api.call('admin.price.change', {
                params: { id: current.timelineId },
                version: current.version!,
                body,
              });
            else await api.call('admin.price.create', { params: { id: sku.id }, body });
            await facts();
            await refresh();
          }}
        >
          <Field name="amount" label="قیمت پایه به تومان" />
          <Field name="reason" label="دلیل تغییر قیمت" />
        </ActionForm>
      )}
      {can('inventory.read') && (
        <p>
          موجود: {account?.onHand ?? 'نامشخص'} — رزرو: {account?.reserved ?? 'نامشخص'} — قابل ارائه:{' '}
          {account?.available ?? 'نامشخص'}
        </p>
      )}
      {can('inventory.read') && account && (
        <History
          key={'stock' + account.version}
          title="تاریخچه موجودی"
          load={async (cursor) => {
            const page = await api.call('admin.inventory.movements', {
              params: { id: account.id },
              query: { limit: 10, ...(cursor ? { cursor } : {}) },
            });
            return {
              next: page.pageInfo.nextCursor,
              items: page.items.map((r) => ({
                id: r.id,
                label: new Date(r.recordedAt).toLocaleString('fa-IR'),
                detail: r.beforeOnHand + ' ← ' + r.afterOnHand + ' — ' + r.reason,
              })),
            };
          }}
        />
      )}
      {can('inventory.adjust') && (
        <ActionForm
          label={account ? 'ثبت اصلاح موجودی' : 'ایجاد حساب موجودی'}
          action={async (d) => {
            if (account)
              await api.call('admin.inventory.adjust', {
                params: { id: account.id },
                version: account.version,
                body: {
                  onHandDelta: text(d, 'quantity'),
                  reasonCode: 'manual_count',
                  reason: text(d, 'reason'),
                },
              });
            else {
              const location = (await api.call('admin.inventory.locations')).items[0]!;
              await api.call('admin.inventory.create', {
                body: {
                  skuId: sku.id,
                  stockLocationId: location.id,
                  initialOnHand: text(d, 'quantity'),
                  reason: text(d, 'reason'),
                },
              });
            }
            await facts();
            await refresh();
          }}
        >
          <Field
            name="quantity"
            label={
              account ? 'تغییر تعداد (مثلاً ۲ یا ‎-۲ با ارقام لاتین)' : 'تعداد اولیه (صفر مجاز است)'
            }
          />
          <Field name="reason" label="دلیل اصلاح موجودی" />
        </ActionForm>
      )}
    </article>
  );
}
function History({
  title,
  load,
}: {
  title: string;
  load: (
    cursor?: string,
  ) => Promise<{ next: string | null; items: { id: string; label: string; detail: string }[] }>;
}) {
  const [data, setData] = useState<Awaited<ReturnType<typeof load>>>();
  return (
    <details>
      <summary>{title}</summary>
      <ActionForm label="نمایش آخرین سوابق" action={async () => setData(await load())}>
        <span>جدیدترین تغییرات ثبت‌شده</span>
      </ActionForm>
      {data && (
        <>
          <ul>
            {data.items.map((item) => (
              <li key={item.id}>
                <time>{item.label}</time>
                <p>{item.detail}</p>
              </li>
            ))}
          </ul>
          {!data.items.length && <p>سابقه‌ای وجود ندارد.</p>}
          {data.next && (
            <ActionForm label="سوابق قدیمی‌تر" action={async () => setData(await load(data.next!))}>
              <span>صفحه بعد سوابق</span>
            </ActionForm>
          )}
        </>
      )}
    </details>
  );
}
