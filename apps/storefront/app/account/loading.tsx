export default function Loading() {
  return (
    <main className="route-state ui-container" aria-busy="true" aria-live="polite">
      <div className="route-state__spinner" aria-hidden="true" />
      <h1>در حال بارگذاری…</h1>
      <p>اطلاعات به‌روز دارومارکت در حال دریافت است.</p>
    </main>
  );
}
