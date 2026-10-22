import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import type { components } from '@daromarket/api-client';
import { api } from '../api.js';
import { latinDigits } from '../digits.js';
import {
  PaginationControls,
  StatusBadge,
  errorMessage,
  fieldText,
} from '../merchandising/AdminUi.js';
import { JalaliDateTimeField } from '../date/JalaliDateTimeField.js';
import { formatPersianDateTime } from '../date/persian.js';

type S = components['schemas'];
type Promotion = S['PromotionAdmin'];
type Product = S['ProductAdmin'];
type Sku = S['SkuAdmin'];

/** A form value the operator must correct; nothing has been sent to the API. */
class FormInputError extends Error {}

function percentToBps(value: string): number {
  if (!/^(?:[1-9][0-9]?)(?:\.[0-9]{1,2})?$|^0\.(?:0[1-9]|[1-9][0-9]?)$/.test(value))
    throw new FormInputError('درصد باید بین ۰٫۰۱ تا ۹۹ با حداکثر دو رقم اعشار باشد.');
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
}

function skuIds(value: string): string[] {
  const ids = [
    ...new Set(
      value
        .split(/[\s,]+/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
  if (!ids.length) throw new FormInputError('حداقل یک SKU ID وارد کنید.');
  return ids;
}
function toman(value: S['Money'] | null): string {
  if (!value) return '';
  return (BigInt(value.minor) / 10n).toString();
}

function effectLabel(item: Promotion): string {
  return item.effectType === 'percentage'
    ? String((item.percentageBps ?? 0) / 100) + '٪'
    : toman(item.fixedAmount) + ' تومان';
}

function phaseLabel(value: Promotion['phase']): string {
  return {
    draft: 'پیش‌نویس',
    scheduled: 'زمان‌بندی‌شده',
    running: 'در حال اجرا',
    expired: 'پایان‌یافته',
    retired: 'متوقف‌شده',
  }[value];
}

export function PromotionsAdmin({
  id,
  create = false,
  capabilities,
}: {
  id?: string;
  create?: boolean;
  capabilities: string[];
}) {
  const navigate = useNavigate();
  const canManage = capabilities.includes('promotion.manage');
  const [items, setItems] = useState<Promotion[]>([]);
  const [promotion, setPromotion] = useState<Promotion>();
  const [error, setError] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [skuText, setSkuText] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [productSkus, setProductSkus] = useState<Record<string, Sku[]>>({});
  const [listQuery, setListQuery] = useState('');
  const [listStatus, setListStatus] = useState<'all' | 'draft' | 'active' | 'retired'>('all');
  const [appliedListQuery, setAppliedListQuery] = useState('');
  const [appliedListStatus, setAppliedListStatus] = useState<
    'all' | 'draft' | 'active' | 'retired'
  >('all');
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([]);
  const [page, setPage] = useState(1);
  const [nextCursor, setNextCursor] = useState<string | null>(null);

  async function loadPromotions(
    nextStart: string | undefined = undefined,
    nextPage = 1,
    history: (string | undefined)[] = [],
    query = appliedListQuery,
    status = appliedListStatus,
  ) {
    const result = await api.call('admin.promotion.list', {
      query: {
        limit: 25,
        ...(query ? { q: query } : {}),
        ...(status !== 'all' ? { status } : {}),
        ...(nextStart ? { cursor: nextStart } : {}),
      },
    });
    setItems(result.items);
    setCursor(nextStart);
    setCursorHistory(history);
    setPage(nextPage);
    setNextCursor(result.pageInfo.nextCursor);
    setAppliedListQuery(query);
    setAppliedListStatus(status);
  }

  async function nextPromotionPage() {
    if (!nextCursor) return;
    await loadPromotions(nextCursor, page + 1, [...cursorHistory, cursor]);
  }

  async function previousPromotionPage() {
    if (!cursorHistory.length) return;
    const history = [...cursorHistory];
    const previousCursor = history.pop();
    await loadPromotions(previousCursor, page - 1, history);
  }

  async function refresh() {
    if (id) setPromotion(await api.call('admin.promotion.get', { params: { id } }));
    else if (!create) await loadPromotions(undefined, 1, [], appliedListQuery, appliedListStatus);
  }

  useEffect(() => {
    void refresh().catch((reason) => setError(errorMessage(reason)));
  }, [id, create]);

  useEffect(() => {
    setSkuText(promotion?.skuIds.join('\n') ?? '');
  }, [promotion?.id, promotion?.version]);

  async function searchProducts() {
    const result = await api.call('admin.product.list', {
      query: { q: productQuery.trim(), limit: 20 },
    });
    setProducts(result.items);
  }

  async function loadProductSkus(productId: string) {
    const result = await api.call('admin.sku.list', { params: { id: productId } });
    setProductSkus((current) => ({ ...current, [productId]: result.items }));
  }

  function addSku(skuId: string) {
    const selected = [
      ...new Set(
        skuText
          .split(/[\s,]+/)
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    ];
    if (selected.includes(skuId)) return;
    if (selected.length >= 500) {
      setError('هر کمپین حداکثر می‌تواند ۵۰۰ SKU داشته باشد.');
      return;
    }
    setSkuText([...selected, skuId].join('\n'));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const data = new FormData(event.currentTarget);
    const effectType = fieldText(data, 'effectType') as 'percentage' | 'fixed_amount';
    // Persian keyboards produce Persian digits and the Persian decimal separator.
    const value = latinDigits(fieldText(data, 'value')).replaceAll('٫', '.');
    const body: S['PromotionWrite'] = {
      name: fieldText(data, 'name'),
      effectType,
      percentageBps: effectType === 'percentage' ? percentToBps(value) : null,
      fixedAmount: effectType === 'fixed_amount' ? { amount: value, unit: 'toman' } : null,
      startsAt: new Date(fieldText(data, 'startsAt')).toISOString(),
      endsAt: new Date(fieldText(data, 'endsAt')).toISOString(),
      skuIds: skuIds(fieldText(data, 'skuIds')),
      reason: fieldText(data, 'reason'),
    };
    if (!body.name || !body.reason) throw new FormInputError('نام کمپین و دلیل تغییر اجباری است.');
    if (promotion && id) {
      setPromotion(
        await api.call('admin.promotion.update', {
          params: { id },
          version: promotion.version,
          body,
        }),
      );
    } else {
      const created = await api.call('admin.promotion.create', { body });
      await navigate('/marketing/promotions/' + created.id);
    }
  }
  if (!id && !create)
    return (
      <>
        <div className="page-header">
          <div>
            <p className="breadcrumb">مارکتینگ / Promotion</p>
            <h1>داروتایم</h1>
            <p>کمپین‌های زمان‌دار SKU-level؛ قیمت پایه توسط Pricing دست‌نخورده می‌ماند.</p>
          </div>
          {canManage && (
            <Link className="button button--primary" to="/marketing/promotions/new">
              + ایجاد داروتایم
            </Link>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        <form
          className="inline-actions"
          onSubmit={(event) => {
            event.preventDefault();
            setError('');
            void loadPromotions(undefined, 1, [], listQuery.trim(), listStatus).catch((reason) =>
              setError(errorMessage(reason)),
            );
          }}
        >
          <input
            type="search"
            value={listQuery}
            onChange={(event) => setListQuery(event.currentTarget.value)}
            placeholder="جستجو در نام کمپین"
            aria-label="جستجو در نام کمپین"
          />
          <select
            value={listStatus}
            onChange={(event) =>
              setListStatus(event.currentTarget.value as 'all' | 'draft' | 'active' | 'retired')
            }
          >
            <option value="all">همه وضعیت‌ها</option>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="retired">Retired</option>
          </select>
          <button type="submit" className="button">
            اعمال فیلتر
          </button>
        </form>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>نام</th>
                <th>وضعیت</th>
                <th>تخفیف</th>
                <th>SKU</th>
                <th>شروع</th>
                <th>پایان</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <b>{item.name}</b>
                    <br />
                    <small>DaroTime</small>
                  </td>
                  <td>
                    <strong>{phaseLabel(item.phase)}</strong>{' '}
                    <small>
                      تنظیم کمپین: <StatusBadge status={item.status} />
                    </small>
                  </td>
                  <td>{effectLabel(item)}</td>
                  <td>{item.skuIds.length}</td>
                  <td>{formatPersianDateTime(item.startsAt)}</td>
                  <td>{formatPersianDateTime(item.endsAt)}</td>
                  <td>
                    <Link className="table-action" to={'/marketing/promotions/' + item.id}>
                      مدیریت
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PaginationControls
          page={page}
          canPrevious={cursorHistory.length > 0}
          canNext={Boolean(nextCursor)}
          onPrevious={() =>
            void previousPromotionPage().catch((reason) => setError(errorMessage(reason)))
          }
          onNext={() => void nextPromotionPage().catch((reason) => setError(errorMessage(reason)))}
        />
      </>
    );

  if (id && !promotion) return <p>{error || 'در حال بارگذاری…'}</p>;
  const current = promotion;
  const defaultStart = current?.startsAt ?? new Date().toISOString();
  const defaultEnd = current?.endsAt ?? new Date(Date.now() + 86_400_000).toISOString();
  return (
    <>
      <div className="page-header">
        <div>
          <p className="breadcrumb">
            <Link to="/marketing/promotions">داروتایم</Link> / {create ? 'ایجاد' : current?.name}
          </p>
          <h1>{create ? 'ایجاد کمپین داروتایم' : current?.name}</h1>
          {current && (
            <p>
              وضعیت: {phaseLabel(current.phase)} · Version {current.version}
            </p>
          )}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {canManage && (
        <form
          className="editor-form"
          onSubmit={(event) =>
            void save(event).catch((reason) =>
              setError(reason instanceof FormInputError ? reason.message : errorMessage(reason)),
            )
          }
        >
          <div className="form-grid">
            <label>
              نام کمپین
              <input name="name" required maxLength={200} defaultValue={current?.name ?? ''} />
            </label>
            <label>
              نوع تخفیف
              <select name="effectType" defaultValue={current?.effectType ?? 'percentage'}>
                <option value="percentage">درصدی</option>
                <option value="fixed_amount">مبلغ ثابت</option>
              </select>
            </label>
            <label>
              مقدار تخفیف
              <input
                name="value"
                required
                inputMode="decimal"
                defaultValue={
                  current
                    ? current.effectType === 'percentage'
                      ? String((current.percentageBps ?? 0) / 100)
                      : toman(current.fixedAmount)
                    : ''
                }
              />
              <small>برای درصد: 10 یا 12.5؛ برای مبلغ ثابت: تومان</small>
            </label>
            <JalaliDateTimeField name="startsAt" label="شروع" defaultValue={defaultStart} />
            <JalaliDateTimeField name="endsAt" label="پایان" defaultValue={defaultEnd} />
          </div>
          <section className="editor-section">
            <h2>انتخاب محصولات و SKUها</h2>
            <div className="list-toolbar">
              <div className="list-toolbar__search">
                <input
                  type="search"
                  value={productQuery}
                  onChange={(event) => setProductQuery(event.currentTarget.value)}
                  placeholder="جستجوی محصول برای افزودن SKU"
                  aria-label="جستجوی محصول برای افزودن SKU"
                />
                <button
                  type="button"
                  className="button"
                  onClick={() =>
                    void searchProducts().catch((reason) => setError(errorMessage(reason)))
                  }
                >
                  جستجو
                </button>
              </div>
            </div>
            {products.length > 0 && (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>محصول</th>
                      <th>وضعیت</th>
                      <th>SKUها</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((product) => (
                      <tr key={product.id}>
                        <td>
                          <b>{product.title}</b>
                          <br />
                          <small>{product.id}</small>
                        </td>
                        <td>
                          <StatusBadge status={product.active ? 'active' : 'inactive'} />
                        </td>
                        <td>
                          {!productSkus[product.id] ? (
                            <button
                              type="button"
                              className="button"
                              onClick={() =>
                                void loadProductSkus(product.id).catch((reason) =>
                                  setError(errorMessage(reason)),
                                )
                              }
                            >
                              نمایش SKUها
                            </button>
                          ) : (
                            <div>
                              {productSkus[product.id]!.map((sku) => (
                                <button
                                  key={sku.id}
                                  type="button"
                                  className="button"
                                  disabled={sku.status !== 'enabled'}
                                  onClick={() => addSku(sku.id)}
                                >
                                  + {sku.code} · {sku.status}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <label>
              SKU IDها
              <textarea
                name="skuIds"
                required
                rows={8}
                value={skuText}
                onChange={(event) => setSkuText(event.currentTarget.value)}
              />
              <small>
                از جستجوی بالا انتخاب کنید یا هر SKU را در یک خط/با کاما وارد کنید؛ حداکثر ۵۰۰ SKU.
              </small>
            </label>
          </section>
          <label>
            دلیل ایجاد/تغییر
            <input name="reason" required maxLength={500} />
          </label>
          <button className="button button--primary" type="submit">
            {current ? 'ذخیره تغییرات' : 'ایجاد Draft'}
          </button>
        </form>
      )}
      {current && canManage && current.status !== 'retired' && (
        <section className="editor-form">
          <h2>Lifecycle</h2>
          <label>
            دلیل عملیات
            <input
              value={actionReason}
              onChange={(e) => setActionReason(e.currentTarget.value)}
              maxLength={500}
            />
          </label>
          {current.status === 'draft' && (
            <button
              className="button button--primary"
              type="button"
              disabled={!actionReason.trim()}
              onClick={() =>
                void api
                  .call('admin.promotion.activate', {
                    params: { id: current.id },
                    version: current.version,
                    body: { reason: actionReason.trim() },
                  })
                  .then(
                    (value) => {
                      setPromotion(value);
                      setActionReason('');
                    },
                    (reason) => setError(errorMessage(reason)),
                  )
              }
            >
              فعال‌سازی / زمان‌بندی
            </button>
          )}
          <button
            className="button"
            type="button"
            disabled={!actionReason.trim()}
            onClick={() =>
              void api
                .call('admin.promotion.retire', {
                  params: { id: current.id },
                  version: current.version,
                  body: { reason: actionReason.trim() },
                })
                .then(
                  (value) => {
                    setPromotion(value);
                    setActionReason('');
                  },
                  (reason) => setError(errorMessage(reason)),
                )
            }
          >
            توقف کمپین
          </button>
        </section>
      )}
    </>
  );
}
