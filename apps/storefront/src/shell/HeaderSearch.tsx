'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link.js';
import { Search } from 'lucide-react';

/**
 * The header is a navigation affordance, not a second autocomplete implementation.
 * Real input, suggestions and local history live at /search/discover.
 */
export function HeaderSearch({ initialQuery = '' }: { initialQuery?: string }) {
  const [scrolled, setScrolled] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const destination =
    '/search/discover' +
    (initialQuery.trim() ? '?q=' + encodeURIComponent(initialQuery.trim()) : '');

  useEffect(() => {
    setHydrated(true);
    let frame = 0;
    let lastY = window.scrollY;
    const syncScroll = () => {
      frame = 0;
      const next = window.scrollY;
      const delta = Math.abs(next - lastY);
      lastY = next;
      if (delta >= 4) setScrolled(next > 96);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(syncScroll);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    // Scroll events are authoritative, including restored positions.
    return () => {
      window.removeEventListener('scroll', onScroll);

      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      className="shell-search-wrap"
      data-mobile-expanded={scrolled ? 'true' : 'false'}
      data-search-hydrated={hydrated ? 'true' : 'false'}
    >
      <Link
        className="shell-search__mobile-trigger"
        href={destination}
        prefetch={false}
        aria-label="باز کردن صفحه جستجو"
      >
        <Search aria-hidden="true" />
      </Link>
      <Link
        className="shell-search shell-search__link"
        href={destination}
        prefetch={false}
        aria-label="جستجو در دارومارکت"
      >
        <span className="shell-search__icon" aria-hidden="true">
          <Search />
        </span>
        <span className="shell-search__link-label">{initialQuery || 'جستجو در دارومارکت'}</span>
        <span className="shell-search__link-action" aria-hidden="true">
          <Search />
          <span>جستجو</span>
        </span>
      </Link>
    </div>
  );
}
