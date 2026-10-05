'use client';

import { useEffect, useMemo, useState } from 'react';
import type { components } from '@daromarket/api-client';

type S = components['schemas'];
type Subscription = S['BackInStockSubscriptionView'];
type Page = S['BackInStockSubscriptionPage'];

function mutationHeaders() {
  return {
    'content-type': 'application/json',
    'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
  };
}

async function parse<T>(response: Response): Promise<T> {
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok)
    throw Object.assign(new Error(String(response.status)), { status: response.status });
  return payload as T;
}

export function BackInStockButton({ productId, skuId }: { productId: string; skuId: string }) {
  const [items, setItems] = useState<Subscription[]>([]);
  const [signedOut, setSignedOut] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const current = useMemo(() => items.find((item) => item.skuId === skuId), [items, skuId]);

  useEffect(() => {
    let active = true;
    void fetch('/api/back-in-stock/', { cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 401) {
          if (active) setSignedOut(true);
          return null;
        }
        return parse<Page>(response);
      })
      .then((page) => {
        if (active && page) setItems(page.items);
      })
      .catch(() => {
        if (active) setError('وضعیت اطلاع‌رسانی موجودی دریافت نشد.');
      });
    return () => {
      active = false;
    };
  }, []);

  if (signedOut)
    return (
      <p className="back-in-stock__signin">
        برای اطلاع از موجود شدن، <a href="/login">وارد حساب شوید</a>.
      </p>
    );

  if (current?.state === 'ready')
    return (
      <div className="back-in-stock" role="status">
        <strong>این محصول دوباره موجود شده است.</strong>
        <span>اعلان برای شماره {current.contactHint} آماده شده است.</span>
      </div>
    );

  async function subscribe() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/back-in-stock/subscriptions/', {
        method: 'POST',
        headers: mutationHeaders(),
        body: JSON.stringify({ productId, skuId }),
      });
      if (response.status === 401) {
        setSignedOut(true);
        return;
      }
      const saved = await parse<Subscription>(response);
      setItems((previous) => [saved, ...previous.filter((item) => item.id !== saved.id)]);
    } catch {
      setError('ثبت درخواست اطلاع‌رسانی انجام نشد. دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!current) return;
    setBusy(true);
    setError('');
    try {
      const page = await fetch('/api/back-in-stock/subscriptions/' + current.id + '/', {
        method: 'DELETE',
        headers: mutationHeaders(),
      }).then(parse<Page>);
      setItems(page.items);
    } catch {
      setError('لغو اطلاع‌رسانی انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="back-in-stock">
      {current?.state === 'active' ? (
        <>
          <strong>اطلاع‌رسانی موجودی فعال است.</strong>
          <span>پس از بازگشت موجودی برای شماره {current.contactHint} آماده می‌شود.</span>
          <button
            type="button"
            className="ui-button ui-button--secondary"
            disabled={busy}
            onClick={() => void cancel()}
          >
            {busy ? 'در حال لغو…' : 'لغو اطلاع‌رسانی'}
          </button>
        </>
      ) : (
        <>
          <strong>وقتی موجود شد به من اطلاع بده</strong>
          <span>این قابلیت فقط با شماره موبایلی که با OTP تأیید شده فعال می‌شود.</span>
          <button
            type="button"
            className="ui-button ui-button--secondary"
            disabled={busy}
            onClick={() => void subscribe()}
          >
            {busy ? 'در حال ثبت…' : 'اطلاع بده'}
          </button>
        </>
      )}
      {error && (
        <span className="back-in-stock__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

export function BackInStockAccountList() {
  const [items, setItems] = useState<Subscription[] | null>(null);
  const [error, setError] = useState('');

  async function load() {
    const page = await fetch('/api/back-in-stock/', { cache: 'no-store' }).then(parse<Page>);
    setItems(page.items);
  }

  useEffect(() => {
    void load().catch(() => setError('دریافت اطلاع‌رسانی‌های موجودی انجام نشد.'));
  }, []);

  async function cancel(id: string) {
    setError('');
    try {
      const page = await fetch('/api/back-in-stock/subscriptions/' + id + '/', {
        method: 'DELETE',
        headers: mutationHeaders(),
      }).then(parse<Page>);
      setItems(page.items);
    } catch {
      setError('لغو اطلاع‌رسانی انجام نشد.');
    }
  }

  return (
    <section className="account-panel back-in-stock-account">
      <h2>اطلاع‌رسانی موجودی</h2>
      {error && (
        <p role="alert" className="account-error">
          {error}
        </p>
      )}
      {items === null ? (
        <p role="status">در حال دریافت…</p>
      ) : items.length === 0 ? (
        <p>درخواستی برای اطلاع از موجود شدن محصول ندارید.</p>
      ) : (
        <ul role="list">
          {items.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.productTitle}</strong>
                <span>
                  {item.state === 'ready' ? 'موجود شد' : 'در انتظار موجودی'} · شماره تأییدشده:{' '}
                  {item.contactHint}
                </span>
              </div>
              <a href={item.productPath}>مشاهده محصول</a>
              <button
                type="button"
                className="button-secondary"
                onClick={() => void cancel(item.id)}
              >
                حذف
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
