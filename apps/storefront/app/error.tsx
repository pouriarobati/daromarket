'use client';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="route-state ui-container" role="alert">
      <span className="route-state__code">!</span>
      <h1>دریافت این بخش انجام نشد</h1>
      <p>اتصال یا اطلاعات صفحه موقتاً در دسترس نیست. می‌توانید دوباره تلاش کنید.</p>
      <div className="route-state__actions">
        <button className="ui-button" type="button" onClick={reset}>
          تلاش دوباره
        </button>
        <a className="ui-button ui-button--secondary" href="/">
          صفحه اصلی
        </a>
      </div>
    </main>
  );
}
