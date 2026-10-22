'use client';

import { useEffect, useId, useRef, useState } from 'react';

export function LegacyArticle({ html }: { html: string }) {
  const root = useRef<HTMLDivElement>(null);
  const prefix = useId();
  const [headings, setHeadings] = useState<Array<{ id: string; text: string }>>([]);
  useEffect(() => {
    const content = root.current;
    if (!content) return;
    const items = Array.from(content.querySelectorAll('h2,h3')).map((heading, index) => {
      const id = heading.id || `${prefix}-section-${index}`;
      heading.id = id;
      return { id, text: heading.textContent ?? '' };
    });
    setHeadings(items);
    // Only the established legacy product-search mapping; other URLs remain unchanged.
    for (const link of content.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      try {
        const url = new URL(link.href);
        if (
          ['daromarket.com', 'www.daromarket.com'].includes(url.hostname) &&
          url.pathname === '/' &&
          url.searchParams.has('s') &&
          url.searchParams.get('post_type') === 'product'
        ) {
          link.href = '/search?q=' + encodeURIComponent(url.searchParams.get('s') ?? '');
        }
      } catch {
        /* Preserve unrecognized legacy references. */
      }
    }
  }, [html, prefix]);
  return (
    <>
      {headings.length > 1 && (
        <nav className="article-toc" aria-label="فهرست مطالب">
          <strong>در این مطلب</strong>
          <ol>
            {headings.map((heading) => (
              <li key={heading.id}>
                <a href={'#' + heading.id}>{heading.text}</a>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div ref={root} className="article-legacy-html" dangerouslySetInnerHTML={{ __html: html }} />
    </>
  );
}
