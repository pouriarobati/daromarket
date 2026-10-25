import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CommerceError, type components } from '@daromarket/api-client';
import { api } from '../api.js';
import { adminErrorText } from '../errors/admin-errors.js';
import { PaginationControls, StatusBadge } from '../merchandising/AdminUi.js';
import { formText } from '../form.js';

type S = components['schemas'];
type ReviewStatus = S['ReviewPublicationStatus'];
type ReviewSource = S['AdminReviewListItem']['sourceKind'];

const statuses: ReviewStatus[] = ['pending', 'published', 'rejected', 'spam', 'trash'];

const statusLabels: Record<ReviewStatus, string> = {
  pending: 'در انتظار بررسی',
  published: 'منتشرشده',
  rejected: 'ردشده',
  spam: 'اسپم',
  trash: 'حذف‌شده',
};

const sourceLabels: Record<ReviewSource, string> = {
  native_customer: 'مشتری دارومارکت',
  legacy_woocommerce: 'WooCommerce قدیمی',
};

function errorText(error: unknown): string {
  if (error instanceof CommerceError) {
    if (error.code === 'PreconditionFailed')
      return 'این نظر هم‌زمان تغییر کرده است. صفحه را تازه کنید و تغییرات جدید را بررسی کنید.';
    if (error.code === 'PermissionDenied')
      return 'اجازه مدیریت نظرات را ندارید. با مدیر دسترسی‌ها هماهنگ کنید.';
    if (error.code === 'InvalidStateTransition')
      return 'این تغییر وضعیت نظر مجاز نیست. وضعیت فعلی آن را بررسی کنید.';
    if (error.code === 'Conflict')
      return 'این عملیات با وضعیت فعلی نظر سازگار نیست. اطلاعات نظر را دوباره بررسی کنید.';
  }
  return adminErrorText(error);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('fa-IR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function ratingLabel(value: number): string {
  return new Intl.NumberFormat('fa-IR').format(value) + ' از ۵';
}

export function ReviewsAdmin({ id, capabilities }: { id?: string; capabilities: string[] }) {
  const canReview = capabilities.includes('content.review');
  const [items, setItems] = useState<S['AdminReviewListItem'][]>([]);
  const [detail, setDetail] = useState<S['AdminReviewDetail']>();
  const [status, setStatus] = useState<ReviewStatus | ''>('');
  const [rating, setRating] = useState<number | ''>('');
  const [appliedStatus, setAppliedStatus] = useState<ReviewStatus | ''>('');
  const [appliedRating, setAppliedRating] = useState<number | ''>('');
  const [source, setSource] = useState<ReviewSource | ''>('');
  const [appliedSource, setAppliedSource] = useState<ReviewSource | ''>('');
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [cursor, setCursor] = useState<string | undefined>();
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function loadList(
    nextStart: string | undefined = undefined,
    nextPage = 1,
    history: (string | undefined)[] = [],
    nextStatus: ReviewStatus | '' = appliedStatus,
    nextRating: number | '' = appliedRating,
    nextSource: ReviewSource | '' = appliedSource,
  ) {
    const result = await api.call('admin.review.list', {
      query: {
        limit: 25,
        ...(nextStatus ? { status: nextStatus } : {}),
        ...(nextRating ? { rating: nextRating } : {}),
        ...(nextSource ? { sourceKind: nextSource } : {}),
        ...(nextStart ? { cursor: nextStart } : {}),
      },
    });
    setItems(result.items);
    setCursor(nextStart);
    setCursorHistory(history);
    setNextCursor(result.pageInfo.nextCursor);
    setPage(nextPage);
    setAppliedStatus(nextStatus);
    setAppliedRating(nextRating);
    setAppliedSource(nextSource);
    setPendingCount(result.pendingCount);
  }

  async function loadDetail() {
    if (!id) return;
    setDetail(await api.call('admin.review.get', { params: { id } }));
  }

  useEffect(() => {
    if (!canReview) return;
    setError('');
    void (id ? loadDetail() : loadList(undefined, 1, [], '', '', '')).catch((failure) =>
      setError(errorText(failure)),
    );
  }, [id, canReview]);

  if (!canReview)
    return (
      <div className="empty-state">
        <h1>نظرات و امتیازها</h1>
        <p>برای مشاهده و مدیریت این بخش به دسترسی Content Review نیاز است.</p>
      </div>
    );

  if (id) {
    if (!detail) return <p role={error ? 'alert' : 'status'}>{error || 'در حال دریافت نظر…'}</p>;
    const review = detail.review;
    return (
      <div className="review-workspace">
        <div className="page-header">
          <div>
            <p className="breadcrumb">
              <Link to="/content/reviews">نظرات و امتیازها</Link> / جزئیات
            </p>
            <h1>نظر {review.reviewerDisplayName}</h1>
            <p>
              {review.productTitle} · امتیاز {ratingLabel(review.rating)}
            </p>
          </div>
          <StatusBadge status={review.status} />
        </div>

        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}

        <section className="admin-card">
          <h2>متن و شواهد نظر</h2>
          <dl className="detail-list">
            <div>
              <dt>محصول</dt>
              <dd>{review.productTitle}</dd>
            </div>
            <div>
              <dt>ثبت‌کننده</dt>
              <dd>{review.reviewerDisplayName}</dd>
            </div>
            <div>
              <dt>امتیاز</dt>
              <dd>{ratingLabel(review.rating)}</dd>
            </div>
            <div>
              <dt>خرید تأییدشده</dt>
              <dd>
                {review.verifiedPurchase
                  ? review.verifiedPurchaseEvidence === 'order_line'
                    ? 'بله — سفارش دارومارکت'
                    : 'بله — تأیید منبع مهاجرت'
                  : 'خیر / اثبات نشده'}
              </dd>
            </div>
            <div>
              <dt>منبع</dt>
              <dd>
                {review.sourceKind === 'legacy_woocommerce' ? 'WooCommerce قدیمی' : 'دارومارکت'}
              </dd>
            </div>
            <div>
              <dt>تاریخ</dt>
              <dd>{formatDate(review.createdAt)}</dd>
            </div>
          </dl>
          <blockquote className="review-admin__body">{detail.text || 'بدون متن'}</blockquote>
          {review.sourceKind === 'legacy_woocommerce' && (
            <p className="muted">
              شناسه منبع: {detail.sourceReviewId ?? '—'} · محصول منبع:{' '}
              {detail.sourceProductId ?? '—'}
            </p>
          )}
        </section>

        <section className="admin-card">
          <h2>Moderation</h2>
          <form
            className="inline-controls"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const nextStatus = formText(form, 'status') as ReviewStatus;
              const reason = formText(form, 'reason');
              if (!reason || !statuses.includes(nextStatus) || nextStatus === review.status) return;
              setError('');
              setMessage('');
              void api
                .call('admin.review.moderate', {
                  params: { id: review.id },
                  version: review.version,
                  body: { status: nextStatus, reason },
                })
                .then((next) => {
                  setDetail(next);
                  event.currentTarget.reset();
                  setMessage('وضعیت نظر با ثبت دلیل در Audit Log به‌روزرسانی شد.');
                })
                .catch((failure) => setError(errorText(failure)));
            }}
          >
            <label>
              وضعیت جدید
              <select name="status" required defaultValue="">
                <option value="" disabled>
                  انتخاب وضعیت
                </option>
                {statuses
                  .filter((value) => value !== review.status)
                  .map((value) => (
                    <option key={value} value={value}>
                      {statusLabels[value]}
                    </option>
                  ))}
              </select>
            </label>
            <label className="inline-controls__grow">
              دلیل
              <input
                name="reason"
                required
                maxLength={1000}
                placeholder="دلیل انتشار، رد یا تغییر وضعیت"
              />
            </label>
            <button type="submit" className="button button--primary">
              ثبت تصمیم
            </button>
          </form>
        </section>

        <section className="admin-card">
          <h2>پاسخ دارومارکت</h2>
          {review.status === 'published' ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const text = formText(new FormData(event.currentTarget), 'text');
                if (!text) return;
                setError('');
                setMessage('');
                void api
                  .call('admin.review.reply.create', {
                    params: { id: review.id },
                    body: { text },
                  })
                  .then(async () => {
                    event.currentTarget.reset();
                    await loadDetail();
                    setMessage('پاسخ عمومی دارومارکت ثبت شد.');
                  })
                  .catch((failure) => setError(errorText(failure)));
              }}
            >
              <label>
                متن پاسخ
                <textarea
                  name="text"
                  rows={3}
                  maxLength={4000}
                  required
                  placeholder="پاسخ عمومی و قابل نمایش به کاربر"
                />
              </label>
              <button type="submit" className="button button--primary">
                ثبت پاسخ
              </button>
            </form>
          ) : (
            <p className="muted">پاسخ عمومی فقط برای نظر منتشرشده قابل ثبت است.</p>
          )}

          {detail.replies.length > 0 ? (
            <ul className="timeline-list">
              {detail.replies.map((reply) => (
                <li key={reply.id}>
                  <b>{reply.authorDisplayName}</b>
                  <span>{reply.text}</span>
                  <small>
                    {statusLabels[reply.status]} · {formatDate(reply.createdAt)}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">پاسخی ثبت نشده است.</p>
          )}
        </section>

        <section className="admin-card">
          <h2>تاریخچه Moderation</h2>
          {detail.history.length > 0 ? (
            <ul className="timeline-list">
              {detail.history.map((entry) => (
                <li key={entry.id}>
                  <b>
                    {entry.fromStatus ? statusLabels[entry.fromStatus] : 'شروع'} →{' '}
                    {statusLabels[entry.toStatus]}
                  </b>
                  <span>{entry.reason}</span>
                  <small>{formatDate(entry.occurredAt)}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">هنوز تغییر وضعیت مدیریتی ثبت نشده است.</p>
          )}
        </section>
      </div>
    );
  }

  async function nextPage() {
    if (!nextCursor) return;
    await loadList(nextCursor, page + 1, [...cursorHistory, cursor]);
  }

  async function previousPage() {
    if (!cursorHistory.length) return;
    const history = [...cursorHistory];
    const previousCursor = history.pop();
    await loadList(previousCursor, page - 1, history);
  }

  return (
    <div className="review-workspace">
      <div className="page-header">
        <div>
          <h1>نظرات و امتیازها</h1>
          <p>Moderation نظرات محصول، شواهد خرید و پاسخ‌های عمومی دارومارکت.</p>
        </div>
        {pendingCount !== null && (
          <button
            type="button"
            className="button"
            disabled={pendingCount === 0}
            onClick={() => {
              setStatus('pending');
              setError('');
              void loadList(undefined, 1, [], 'pending', rating, source).catch((failure) =>
                setError(errorText(failure)),
              );
            }}
          >
            {pendingCount
              ? new Intl.NumberFormat('fa-IR').format(pendingCount) + ' نظر در انتظار بررسی'
              : 'نظری در انتظار بررسی نیست'}
            {appliedSource ? ' (' + sourceLabels[appliedSource] + ')' : ''}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <form
        className="filter-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          setError('');
          void loadList(undefined, 1, [], status, rating, source).catch((failure) =>
            setError(errorText(failure)),
          );
        }}
      >
        <label>
          وضعیت
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value as ReviewStatus | '')}
          >
            <option value="">همه وضعیت‌ها</option>
            {statuses.map((value) => (
              <option key={value} value={value}>
                {statusLabels[value]}
              </option>
            ))}
          </select>
        </label>
        <label>
          امتیاز
          <select
            value={rating}
            onChange={(event) => setRating(event.target.value ? Number(event.target.value) : '')}
          >
            <option value="">همه امتیازها</option>
            {[5, 4, 3, 2, 1].map((value) => (
              <option key={value} value={value}>
                {ratingLabel(value)}
              </option>
            ))}
          </select>
        </label>
        <label>
          منبع
          <select
            value={source}
            onChange={(event) => setSource(event.target.value as ReviewSource | '')}
          >
            <option value="">همه منابع</option>
            {(Object.keys(sourceLabels) as ReviewSource[]).map((value) => (
              <option key={value} value={value}>
                {sourceLabels[value]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit">اعمال فیلتر</button>
        {(appliedStatus || appliedRating || appliedSource) && (
          <button
            type="button"
            onClick={() => {
              setStatus('');
              setRating('');
              setSource('');
              void loadList(undefined, 1, [], '', '', '').catch((failure) =>
                setError(errorText(failure)),
              );
            }}
          >
            پاک‌کردن فیلتر
          </button>
        )}
      </form>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>محصول</th>
              <th>کاربر</th>
              <th>منبع</th>
              <th>امتیاز</th>
              <th>خرید تأییدشده</th>
              <th>وضعیت</th>
              <th>تاریخ</th>
              <th>عملیات</th>
            </tr>
          </thead>
          <tbody>
            {items.map((review) => (
              <tr key={review.id}>
                <td>{review.productTitle}</td>
                <td>{review.reviewerDisplayName}</td>
                <td>{sourceLabels[review.sourceKind]}</td>
                <td>{ratingLabel(review.rating)}</td>
                <td>{review.verifiedPurchase ? 'بله' : 'خیر'}</td>
                <td>
                  <StatusBadge status={review.status} />
                </td>
                <td>{formatDate(review.createdAt)}</td>
                <td>
                  <Link className="button" to={'/content/reviews/' + review.id}>
                    بررسی
                  </Link>
                </td>
              </tr>
            ))}
            {!items.length && (
              <tr>
                <td colSpan={8}>نظری با این فیلترها پیدا نشد.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <PaginationControls
        page={page}
        canPrevious={cursorHistory.length > 0}
        canNext={Boolean(nextCursor)}
        onPrevious={() => void previousPage().catch((failure) => setError(errorText(failure)))}
        onNext={() => void nextPage().catch((failure) => setError(errorText(failure)))}
      />
    </div>
  );
}
