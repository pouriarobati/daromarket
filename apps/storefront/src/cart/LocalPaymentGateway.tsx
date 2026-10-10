'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function LocalPaymentGateway({
  checkoutId,
  attemptId,
}: {
  checkoutId: string;
  attemptId: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<'waiting' | 'busy' | 'success' | 'failed' | 'pending'>(
    'waiting',
  );
  const [message, setMessage] = useState('');
  async function returnFromGateway() {
    if (state === 'busy') return;
    setState('busy');
    setMessage('');
    try {
      const response = await fetch(
        '/api/local-payment/' + encodeURIComponent(checkoutId) + '/complete/',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ attemptId }),
          cache: 'no-store',
        },
      );
      const result = (await response.json().catch(() => null)) as {
        status?: string;
        scenario?: string;
      } | null;
      if (!response.ok) {
        setState('pending');
        setMessage(
          result?.scenario === 'verify_timeout'
            ? 'استعلام درگاه Timeout شد؛ پرداخت هنوز تأیید نشده است.'
            : 'تأیید پرداخت ناموفق یا نامشخص است؛ سفارش پرداخت‌شده محسوب نمی‌شود.',
        );
        return;
      }
      setState(result?.status === 'captured' ? 'success' : 'failed');
      setMessage(
        result?.status === 'captured'
          ? 'بازگشت موفق: پرداخت در دیتابیس ثبت شد.'
          : 'بازگشت ناموفق: وضعیت پرداخت سفارش ناموفق ثبت شد.',
      );
      router.refresh();
    } catch {
      setState('pending');
      setMessage('ارتباط با سرور برقرار نشد. وضعیت پرداخت را مجدداً استعلام کنید.');
    }
  }
  return (
    <main
      dir="rtl"
      style={{
        maxWidth: 520,
        margin: '4rem auto',
        padding: '1.5rem',
        border: '1px solid #ddd',
        borderRadius: 12,
      }}
    >
      <h1>درگاه پرداخت آزمایشی دارومارکت</h1>
      <p>فقط در محیط لوکال توسعه فعال است. هیچ پولی منتقل نمی‌شود.</p>
      <p>بازگشت از درگاه با همان مسیر تأیید پرداخت Backend پردازش خواهد شد.</p>
      <button
        type="button"
        className="ui-button"
        disabled={state === 'busy'}
        onClick={() => void returnFromGateway()}
      >
        {state === 'busy'
          ? 'در حال شبیه‌سازی Callback و Verify…'
          : 'بازگشت از درگاه و استعلام نتیجه'}
      </button>
      {message && <p role="status">{message}</p>}
      <p>
        <a href={'/checkout/' + checkoutId}>بازگشت به سفارش و بررسی وضعیت</a>
      </p>
      {state === 'pending' && <p>در این سناریو وضعیت سفارش عمداً پرداخت‌نشده باقی می‌ماند.</p>}
    </main>
  );
}
