'use client';

import { useRef, useState } from 'react';

export function ZibalPaymentChoice({
  checkoutId,
  paymentStatus,
}: {
  checkoutId: string;
  paymentStatus: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const key = useRef<string | null>(null);
  async function start() {
    if (busy) return;
    setBusy(true);
    setMessage('');
    if (!key.current)
      key.current =
        crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
    try {
      const response = await fetch('/api/payment/zibal/' + checkoutId + '/start/', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': key.current,
        },
        body: '{}',
      });
      if (!response.ok) throw new Error('شروع پرداخت انجام نشد؛ وضعیت سفارش را بررسی کنید.');
      const data = (await response.json()) as { redirectUrl: string };
      const url = new URL(data.redirectUrl);
      if (
        url.protocol !== 'https:' ||
        url.origin !== 'https://gateway.zibal.ir' ||
        !/^\/start\/[1-9][0-9]+$/.test(url.pathname)
      )
        throw new Error('آدرس درگاه پرداخت معتبر نیست.');
      window.location.assign(url.href);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ارتباط با درگاه برقرار نشد.');
      setBusy(false);
    }
  }
  if (paymentStatus === 'paid' || paymentStatus === 'refunded') return null;
  return (
    <section dir="rtl" style={{ marginTop: 20 }}>
      <button className="ui-button" type="button" disabled={busy} onClick={() => void start()}>
        {busy ? 'در حال اتصال به درگاه...' : 'پرداخت اینترنتی با زیبال'}
      </button>
      {message && <p role="alert">{message}</p>}
    </section>
  );
}
