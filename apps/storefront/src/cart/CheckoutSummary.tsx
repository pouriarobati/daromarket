'use client';

import { useEffect, useState } from 'react';
import type { components } from '@daromarket/api-client';

type Attempt = components['schemas']['CheckoutAttemptView'];

function toman(irr: string | null): string {
  if (irr === null) return 'هنوز محاسبه نشده';
  return new Intl.NumberFormat('fa-IR').format(BigInt(irr) / 10n) + ' تومان';
}

export function CheckoutSummary({ id }: { id: string }) {
  const [attempt, setAttempt] = useState<Attempt>();
  const [error, setError] = useState('');

  useEffect(() => {
    void fetch('/api/checkout/' + encodeURIComponent(id), { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('checkout');
        return (await response.json()) as Attempt;
      })
      .then(setAttempt)
      .catch(() => setError('اطلاعات فرایند خرید پیدا نشد.'));
  }, [id]);

  if (!attempt) return <p role="status">{error || 'در حال دریافت اطلاعات خرید…'}</p>;
  return (
    <section className="checkout-summary" aria-labelledby="checkout-summary-title">
      <header>
        <div>
          <h1 id="checkout-summary-title">خلاصه فرایند خرید</h1>
          <p>اطلاعات تماس و آدرس ثبت شده و quote خرید به‌صورت immutable ذخیره شده است.</p>
        </div>
        <span className="ui-badge">{attempt.quote.status}</span>
      </header>

      <div className="checkout-summary__grid">
        <article>
          <h2>دریافت‌کننده</h2>
          <p>{attempt.guestName || '—'}</p>
          <p>{attempt.phone || '—'}</p>
          <p>{attempt.email || 'ایمیل ثبت نشده'}</p>
        </article>
        <article>
          <h2>آدرس</h2>
          <p>
            {attempt.address.province}، {attempt.address.city}
          </p>
          <p>{attempt.address.addressLine1}</p>
          {attempt.address.addressLine2 && <p>{attempt.address.addressLine2}</p>}
          {attempt.address.postalCode && <p>کد پستی: {attempt.address.postalCode}</p>}
        </article>
      </div>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>محصول</th>
              <th>تعداد</th>
              <th>قیمت واحد</th>
              <th>جمع</th>
            </tr>
          </thead>
          <tbody>
            {attempt.quote.lines.map((line) => (
              <tr key={line.id}>
                <td>{line.title}</td>
                <td>{line.quantity}</td>
                <td>{toman(line.unitSellingIrr)}</td>
                <td>{toman(line.lineSubtotalIrr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <aside className="checkout-summary__totals">
        <p>
          جمع کالاها <strong>{toman(attempt.quote.subtotalIrr)}</strong>
        </p>
        <p>
          تخفیف <strong>{toman(attempt.quote.discountIrr)}</strong>
        </p>
        <p>
          ارسال <strong>{toman(attempt.quote.shippingIrr)}</strong>
        </p>
        <p>
          مالیات <strong>{toman(attempt.quote.taxIrr)}</strong>
        </p>
        <p>
          مبلغ نهایی <strong>{toman(attempt.quote.totalIrr)}</strong>
        </p>
      </aside>
      {attempt.quote.status === 'delivery_unresolved' && (
        <div className="ui-feedback ui-feedback--info">
          اطلاعات Checkout ثبت شده است. انتخاب روش ارسال، رزرو موجودی و ایجاد سفارش در مرحله بعدی
          Commerce انجام می‌شود.
        </div>
      )}
      <div className="checkout-form__actions">
        <a className="ui-button ui-button--secondary" href="/cart">
          بازگشت به سبد خرید
        </a>
      </div>
    </section>
  );
}
