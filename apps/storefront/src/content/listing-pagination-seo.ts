/** Share a single page-number and canonical contract across SSR and client pagination. */
export function blogListingPage(value: string | undefined): number {
  return Math.max(1, Number.parseInt(value ?? '1', 10) || 1);
}

export function blogListingCanonical(origin: string, path: string, page: number): string {
  const url = new URL(path, origin);
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  if (page > 1) url.searchParams.set('page', String(page));
  return url.href;
}
