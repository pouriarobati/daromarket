import { StorefrontShell } from '../src/shell/StorefrontShell';

export default function NotFound() {
  return (
    <StorefrontShell>
      <section className="route-state">
        <span className="route-state__code">۴۰۴</span>
        <h1>صفحه پیدا نشد</h1>
        <p>ممکن است آدرس تغییر کرده باشد یا این صفحه دیگر در دسترس نباشد.</p>
        <div className="route-state__actions">
          <a className="ui-button" href="/">
            صفحه اصلی
          </a>
          <a className="ui-button ui-button--secondary" href="/search">
            جستجوی محصولات
          </a>
        </div>
      </section>
    </StorefrontShell>
  );
}
