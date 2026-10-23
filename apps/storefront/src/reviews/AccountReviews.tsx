'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, MessageSquareText } from 'lucide-react';
import type { components } from '@daromarket/api-client';

type Summary = components['schemas']['CustomerReviewSummary'];
type Status = components['schemas']['ReviewPublicationStatus'];

const statusLabels: Record<Status, string> = {
  pending: 'در انتظار بررسی',
  published: 'منتشر شده',
  rejected: 'بررسی شده',
  spam: 'بررسی شده',
  trash: 'بررسی شده',
};

export function AccountReviews() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void fetch('/api/customer-reviews/', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const value = (await response.json()) as Summary;
        if (active) setSummary(value);
      })
      .catch(() => {
        if (active) setError('دریافت نظرات شما انجام نشد.');
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="account-panel" id="reviews" aria-labelledby="reviews-heading">
      <div className="account-section__intro">
        <div>
          <h2 id="reviews-heading">نظرات من</h2>
          <p>درباره محصولاتی که تحویل گرفته‌اید نظر بدهید؛ نظرها پس از بررسی منتشر می‌شوند.</p>
        </div>
        <MessageSquareText size={21} aria-hidden="true" />
      </div>
      {error ? (
        <p role="alert" className="account-error">
          {error}
        </p>
      ) : !summary ? (
        <p role="status">در حال دریافت…</p>
      ) : !summary.awaiting.length && !summary.reviews.length ? (
        <div className="account-empty">
          <MessageSquareText size={26} aria-hidden="true" />
          <strong>هنوز نظری ثبت نکرده‌اید</strong>
          <p>پس از تحویل سفارش، محصولات آن برای ثبت نظر اینجا نمایش داده می‌شوند.</p>
        </div>
      ) : (
        <>
          {summary.awaiting.length > 0 && (
            <div className="account-reviews__group">
              <h3>منتظر نظر شما</h3>
              <ul className="account-reviews" role="list">
                {summary.awaiting.map((item) => (
                  <li key={item.productId}>
                    <div>
                      <strong>{item.productTitle}</strong>
                      <span>تحویل‌شده در سفارش {item.deliveredOrderNumber}</span>
                    </div>
                    <a
                      className="ui-button ui-button--secondary"
                      href={item.productPath + '#reviews'}
                      aria-label={'ثبت نظر برای ' + item.productTitle}
                    >
                      ثبت نظر <ChevronLeft size={17} aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {summary.reviews.length > 0 && (
            <div className="account-reviews__group">
              <h3>نظرهای ثبت‌شده</h3>
              <ul className="account-reviews" role="list">
                {summary.reviews.map((item) => (
                  <li key={item.review.id}>
                    <div>
                      <strong>{item.productTitle}</strong>
                      <span>
                        <span aria-label={`امتیاز ${item.review.rating} از ۵`}>
                          <span aria-hidden="true">{'★'.repeat(item.review.rating)}</span>
                        </span>{' '}
                        · {statusLabels[item.review.status]}
                      </span>
                    </div>
                    <a href={item.productPath + '#reviews'}>
                      {item.review.editable ? 'ویرایش نظر' : 'مشاهده محصول'}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
