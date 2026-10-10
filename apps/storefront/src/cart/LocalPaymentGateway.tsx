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
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState('');
  async function simulateReturn() {
    setBusy(true);
    try {
      const response = await fetch('/api/payment-simulator/' + checkoutId + '/return/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ attemptId }),
      });
      if (!response.ok) throw new Error('ثبت بازگشت آزمایشی ناموفق بود.');
      const data = (await response.json()) as {
        scenario: string;
        paymentStatus: string;
        result: string;
        returnUrl: string;
      };
      setOutcome('نتیجه: ' + data.result + ' / وضعیت پرداخت: ' + data.paymentStatus);
      if (data.returnUrl !== '/checkout/' + checkoutId) throw new Error('آدرس بازگشت نامعتبر');
      router.replace(data.returnUrl);
      router.refresh();
    } catch (error) {
      setOutcome(error instanceof Error ? error.message : 'خطای شبیه‌ساز');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      dir="rtl"
      style={{
        maxWidth: 630,
        margin: '40px auto',
        padding: 24,
        border: '1px solid #94a3b8',
        borderRadius: 12,
      }}
    >
      <h1>درگاه پرداخت آزمایشی دارومارکت</h1>
      <p>
        این صفحه بازگشت از درگاه را شبیه‌سازی می‌کند. هیچ وجهی از کارت یا حساب بانکی برداشت نخواهد
        شد.
      </p>
      <p>
        شناسه Attempt: <code dir="ltr">{attemptId}</code>
      </p>
      <button
        className="ui-button"
        type="button"
        disabled={busy}
        onClick={() => void simulateReturn()}
      >
        {busy ? 'در حال پردازش بازگشت...' : 'شبیه‌سازی Callback و بازگشت به سفارش'}
      </button>
      {outcome && <p role="status">{outcome}</p>}
    </section>
  );
}
