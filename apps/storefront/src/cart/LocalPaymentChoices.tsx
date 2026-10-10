'use client';

import { useState } from 'react';

const scenarios = [
  { code: 'success', title: 'پرداخت موفق', desc: 'استعلام تأیید شده و سفارش پرداخت می‌شود' },
  { code: 'failed', title: 'پرداخت ناموفق', desc: 'بازگشت با خطای پرداخت' },
  { code: 'cancelled', title: 'انصراف از پرداخت', desc: 'انصراف کاربر در درگاه' },
  { code: 'timeout', title: 'قطع ارتباط / Timeout', desc: 'پرداخت در وضعیت نامشخص باقی می‌ماند' },
  {
    code: 'duplicate_callback',
    title: 'Callback تکراری',
    desc: 'رویداد موفق دوبار بازمی‌گردد، یک بار ثبت می‌شود',
  },
  { code: 'late_success', title: 'تأیید دیرهنگام', desc: 'ابتدا ناموفق و سپس تأیید موفق' },
  {
    code: 'amount_mismatch',
    title: 'مغایرت مبلغ',
    desc: 'مبلغ تأیید نمی‌شود و سفارش پرداخت‌نشده باقی می‌ماند',
  },
] as const;

export function LocalPaymentChoices({
  checkoutId,
  paymentStatus,
}: {
  checkoutId: string;
  paymentStatus: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function select(scenario: (typeof scenarios)[number]['code']) {
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch(
        '/api/payment-simulator/' + encodeURIComponent(checkoutId) + '/start/',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ scenario }),
        },
      );
      if (!res.ok) throw new Error('امکان شروع این سناریو برای سفارش فعلی وجود ندارد.');
      const data = (await res.json()) as { redirectUrl: string };
      if (!data.redirectUrl.startsWith('/checkout/' + checkoutId + '/payment-simulator?'))
        throw new Error('آدرس بازگشت نامعتبر است.');
      window.location.assign(data.redirectUrl);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'خطای پرداخت آزمایشی');
      setBusy(false);
    }
  }
  return (
    <section
      dir="rtl"
      aria-label="درگاه پرداخت آزمایشی"
      style={{ marginTop: 24, padding: 16, border: '1px dashed #94a3b8', borderRadius: 12 }}
    >
      <strong>درگاه‌های تست لوکال — بدون پرداخت واقعی</strong>
      <p style={{ marginTop: 8 }}>
        این گزینه‌ها فقط روی localhost فعال‌اند و نتیجه در دیتابیس توسعه ذخیره می‌شود. وضعیت سفارش:{' '}
        {paymentStatus}
      </p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))',
          gap: 10,
        }}
      >
        {scenarios.map((scenario) => (
          <button
            className="ui-button ui-button--secondary"
            key={scenario.code}
            type="button"
            disabled={busy || paymentStatus === 'paid' || paymentStatus === 'refunded'}
            onClick={() => void select(scenario.code)}
            style={{ display: 'grid', gap: 5, textAlign: 'right', whiteSpace: 'normal' }}
          >
            <b>{scenario.title}</b>
            <small>{scenario.desc}</small>
          </button>
        ))}
      </div>
      {message && <p role="alert">{message}</p>}
    </section>
  );
}
