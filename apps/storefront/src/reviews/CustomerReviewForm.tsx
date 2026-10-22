'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import type { components } from '@daromarket/api-client';
import { normalizeDraft, reviewDraftError } from './review-draft.ts';

type View = components['schemas']['CustomerReviewView'];

const ratingLabels = ['خیلی بد', 'بد', 'معمولی', 'خوب', 'عالی'];

function mutationHeaders() {
  return {
    'content-type': 'application/json',
    'idempotency-key': crypto.randomUUID() + crypto.randomUUID(),
  };
}

export function CustomerReviewForm({ productId }: { productId: string }) {
  const id = useId();
  const endpoint = '/api/customer-reviews/products/' + productId + '/';
  const [view, setView] = useState<View | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  function accept(next: View) {
    setView(next);
    setRating(next.review?.rating ?? 0);
    setText(next.review?.text ?? '');
    setDisplayName(next.review?.displayName ?? next.suggestedDisplayName ?? '');
  }

  async function load() {
    const response = await fetch(endpoint, { cache: 'no-store' });
    if (response.status === 401) {
      setSignedOut(true);
      return;
    }
    if (!response.ok) throw new Error(String(response.status));
    accept((await response.json()) as View);
  }

  useEffect(() => {
    void load().catch(() => setError('وضعیت ثبت نظر دریافت نشد.'));
  }, [productId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const draft = { rating, text, displayName };
    const problem = reviewDraftError(draft);
    setError(problem ?? '');
    setSaved(false);
    if (problem) return;
    setBusy(true);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: mutationHeaders(),
        body: JSON.stringify({
          ...normalizeDraft(draft),
          ...(view?.review ? { version: view.review.version } : {}),
        }),
      });
      if (response.status === 401) return setSignedOut(true);
      if (response.status === 409 || response.status === 412) {
        await load();
        return setError('نظر شما در این فاصله تغییر کرده است. وضعیت تازه را ببینید.');
      }
      if (!response.ok) throw new Error(String(response.status));
      accept((await response.json()) as View);
      setSaved(true);
    } catch {
      setError('ثبت نظر انجام نشد. دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  if (signedOut)
    return (
      <p className="customer-review__note">
        برای ثبت نظر درباره محصولی که خریده‌اید، <a href="/login">وارد حساب شوید</a>.
      </p>
    );
  if (!view)
    return error ? (
      <p className="customer-review__note" role="alert">
        {error}
      </p>
    ) : null;
  if (view.review && !view.review.editable)
    return (
      <p className="customer-review__note" role="status">
        {view.review.status === 'published'
          ? 'نظر شما برای این محصول منتشر شده است. سپاس از همراهی شما.'
          : 'نظر شما برای این محصول بررسی شده و دیگر قابل ویرایش نیست.'}
      </p>
    );
  if (!view.eligible && !view.review)
    return (
      <p className="customer-review__note">
        پس از تحویل سفارشی که این محصول را دارد، می‌توانید درباره آن نظر بدهید.
      </p>
    );

  return (
    <form className="customer-review" onSubmit={(event) => void submit(event)} noValidate>
      <h3>{view.review ? 'ویرایش نظر شما' : 'نظر خود را بنویسید'}</h3>
      {view.review && (
        <p className="customer-review__note" role="status">
          نظر شما در انتظار بررسی است و تا پیش از تأیید می‌توانید آن را ویرایش کنید.
        </p>
      )}
      <fieldset className="customer-review__rating">
        <legend>امتیاز شما</legend>
        {ratingLabels.map((label, index) => (
          <label key={label}>
            <input
              type="radio"
              name={id + '-rating'}
              value={index + 1}
              checked={rating === index + 1}
              onChange={() => setRating(index + 1)}
            />
            <span aria-hidden="true">{'★'.repeat(index + 1)}</span>
            <span className="customer-review__rating-label">{label}</span>
          </label>
        ))}
      </fieldset>
      <label className="customer-review__field">
        متن نظر
        <textarea
          name="text"
          rows={4}
          minLength={10}
          maxLength={2000}
          required
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <div className="customer-review__field">
        <label htmlFor={id + '-name'}>نام نمایشی</label>
        <input
          id={id + '-name'}
          name="displayName"
          minLength={2}
          maxLength={40}
          required
          autoComplete="nickname"
          aria-describedby={id + '-name-hint'}
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
        />
        <small id={id + '-name-hint'}>
          این نام کنار نظر شما نمایش داده می‌شود؛ شماره موبایل هرگز نمایش داده نمی‌شود.
        </small>
      </div>
      {error && (
        <p className="customer-review__error" role="alert">
          {error}
        </p>
      )}
      {saved && (
        <p className="customer-review__saved" role="status">
          نظر شما ثبت شد و پس از تأیید کارشناسان نمایش داده می‌شود.
        </p>
      )}
      <button type="submit" className="ui-button ui-button--primary" disabled={busy}>
        {busy ? 'در حال ثبت…' : view.review ? 'ذخیره تغییرات' : 'ثبت نظر'}
      </button>
    </form>
  );
}
