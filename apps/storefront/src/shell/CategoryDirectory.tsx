'use client';

import { useState, useId, useEffect, useRef } from 'react';
import { ChevronDown, ChevronLeft, LayoutGrid } from 'lucide-react';
import type { DirectoryCategory } from './category-directory-data.ts';
import { ResponsiveMedia } from '../ui/ResponsiveMedia.tsx';
import { responsiveImageManifest } from '../ui/responsive-media.ts';

/** Keep every published category reachable, including orphaned legacy nodes. */
export function orderedDirectory(
  categories: readonly DirectoryCategory[],
): Array<{ category: DirectoryCategory; depth: number }> {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const children = new Map<string, DirectoryCategory[]>();
  for (const category of categories) {
    if (!category.parentId || category.parentId === category.id) continue;
    const current = children.get(category.parentId) ?? [];
    current.push(category);
    children.set(category.parentId, current);
  }
  const visited = new Set<string>();
  const ordered: Array<{ category: DirectoryCategory; depth: number }> = [];
  const walk = (category: DirectoryCategory, depth: number) => {
    if (visited.has(category.id)) return;
    visited.add(category.id);
    ordered.push({ category, depth: Math.min(depth, 3) });
    for (const child of children.get(category.id) ?? []) walk(child, depth + 1);
  };
  categories
    .filter((category) => !category.parentId || !byId.has(category.parentId))
    .forEach((category) => walk(category, 0));
  // Keep cyclic and malformed legacy taxonomy visible as standalone roots.
  for (const category of categories) walk(category, 0);
  return ordered;
}

export function groupedDirectory(categories: readonly DirectoryCategory[]) {
  const groups: Array<{
    root: DirectoryCategory;
    children: Array<{ category: DirectoryCategory; depth: number }>;
  }> = [];
  for (const entry of orderedDirectory(categories)) {
    if (entry.depth === 0 || groups.length === 0) {
      groups.push({ root: entry.category, children: [] });
    } else {
      groups[groups.length - 1]!.children.push(entry);
    }
  }
  return groups;
}

function ProductCount({ count }: { count: number | null }) {
  if (count === null) return null;
  return <small>{new Intl.NumberFormat('fa-IR').format(count)} محصول</small>;
}

/** Separate a trailing Latin translation without changing the catalog name or route. */
export function categoryDisplayName(name: string) {
  const match = name.trim().match(/^(.*?)\s*\(([A-Za-z][A-Za-z0-9 &+./-]*)\)\s*$/);
  return match
    ? { primary: match[1]!.trim(), secondary: match[2]! }
    : { primary: name, secondary: '' };
}

const artworkCaptions: Readonly<Record<string, string>> = {
  'پروتئین وی': 'وی',
  'بی سی ای ای': 'BCAA',
  'مکمل کاهش وزن ورزشی': 'کاهش وزن',
  'افزایش حجم و وزن': 'حجم و وزن',
  'پمپ و پیش از تمرین': 'پیش از تمرین',
  'مراقبت از پوست و مو': 'پوست و مو',
  'مراقبت از مو': 'مراقبت مو',
  'مکمل های عمومی': 'عمومی',
  'مکمل های بانوان': 'بانوان',
  'مکمل های آقایان': 'آقایان',
  'مکمل های سالمندان': 'سالمندان',
  'مکمل های کودکان': 'کودکان',
  'مکمل های رژیمی و غذایی': 'رژیمی و غذایی',
};

export function categoryArtworkCaption(name: string) {
  const { primary } = categoryDisplayName(name);
  return artworkCaptions[primary] ?? primary;
}

function CategoryArtwork({
  category,
  rail = false,
  caption,
}: {
  category: DirectoryCategory;
  rail?: boolean;
  caption?: string;
}) {
  const hasImage = category.media && responsiveImageManifest(category.media);
  return (
    <span
      className={
        rail
          ? 'category-browser__root-art'
          : caption
            ? 'category-browser__art category-browser__art--captioned'
            : 'category-browser__art'
      }
    >
      {hasImage ? (
        <ResponsiveMedia
          media={category.media!}
          sizes={rail ? '64px' : '96px'}
          alt=""
          pictureClassName="category-browser__media"
          imageClassName="category-browser__img"
        />
      ) : (
        <LayoutGrid aria-hidden="true" />
      )}
      {caption && (
        <span className="category-browser__image-caption" aria-hidden="true" dir="auto">
          {caption}
        </span>
      )}
    </span>
  );
}

function CategoryTile({ category, all = false }: { category: DirectoryCategory; all?: boolean }) {
  const display = categoryDisplayName(category.name);
  return (
    <a
      className="category-browser__tile"
      href={category.path}
      aria-label={all ? `همه ${category.name}` : category.name}
    >
      {all ? (
        <span className="category-browser__art category-browser__art--all">
          <LayoutGrid aria-hidden="true" />
        </span>
      ) : (
        <CategoryArtwork category={category} caption={categoryArtworkCaption(category.name)} />
      )}
      <span className="category-browser__tile-label">
        <bdi className="category-browser__name" dir="auto">
          {all ? `همه ${display.primary}` : display.primary}
        </bdi>
        {display.secondary && (
          <bdi className="category-browser__translation" dir="ltr">
            ({display.secondary})
          </bdi>
        )}
      </span>
      {!all && <ProductCount count={category.count} />}
    </a>
  );
}

function CategoryChildren({
  categories,
  parentId,
  ancestors = [],
  level = 0,
  allCategory,
}: {
  categories: DirectoryCategory[];
  parentId: string;
  ancestors?: string[];
  level?: number;
  allCategory?: DirectoryCategory;
}) {
  const lineage = [...ancestors, parentId];
  const children = categories.filter(
    (category) => category.parentId === parentId && !lineage.includes(category.id),
  );
  const hasChildren = (category: DirectoryCategory) =>
    categories.some(
      (entry) =>
        entry.parentId === category.id && entry.id !== category.id && !lineage.includes(entry.id),
    );
  const firstSectionId = children.find(hasChildren)?.id;
  return (
    <div className="category-browser__children">
      {children.map((category) =>
        hasChildren(category) ? (
          <details
            className="category-browser__section"
            key={category.id}
            open={level === 0 && category.id === firstSectionId}
          >
            <summary>
              <span>{category.name}</span>
              <ChevronDown aria-hidden="true" />
            </summary>
            <CategoryChildren
              categories={categories}
              parentId={category.id}
              ancestors={lineage}
              level={level + 1}
              allCategory={category}
            />
          </details>
        ) : (
          <CategoryTile key={category.id} category={category} />
        ),
      )}
      {allCategory && <CategoryTile category={allCategory} all />}
    </div>
  );
}

export function CategoryDirectory({ categories }: { categories: DirectoryCategory[] }) {
  const groups = groupedDirectory(categories);
  const [selectedId, setSelectedId] = useState(
    groups.find((group) => group.children.length > 0)?.root.id ?? groups[0]?.root.id ?? '',
  );
  const selected = groups.find((group) => group.root.id === selectedId) ?? groups[0];
  const panelId = useId();
  const browserRef = useRef<HTMLDivElement>(null);
  const rootsRef = useRef<HTMLElement>(null);
  const [hasMoreRoots, setHasMoreRoots] = useState(false);
  const updateRootOverflow = () => {
    const roots = rootsRef.current;
    if (roots) setHasMoreRoots(roots.scrollHeight - roots.clientHeight - roots.scrollTop > 2);
  };

  useEffect(() => {
    const browser = browserRef.current;
    const roots = rootsRef.current;
    const shell = browser?.closest('.storefront-shell');
    if (!browser || !roots || !shell) return;
    let frame = 0;
    const measure = () => {
      if (window.matchMedia('(max-width: 39.99rem)').matches) {
        const viewport = window.visualViewport;
        let bottom = viewport ? viewport.height + viewport.offsetTop : window.innerHeight;
        for (const dock of shell.querySelectorAll('.shell-mobile-nav, .shell-mobile-basket')) {
          const rect = dock.getBoundingClientRect();
          if (rect.height > 0) bottom = Math.min(bottom, rect.top);
        }
        // Read real dock/header geometry: basket wrapping and device heights vary.
        const available = Math.max(0, bottom - browser.getBoundingClientRect().top - 8);
        const minimum = parseFloat(getComputedStyle(document.documentElement).fontSize) * 4.5;
        const count = roots.children.length || 1;
        // When the rail cannot fit, leave about a third of the next card visible.
        const visibleRows =
          available / count >= minimum
            ? count
            : Math.max(1, Math.floor(available / minimum - 0.35)) + 0.35;
        browser.style.setProperty('--category-browser-height', available + 'px');
        browser.style.setProperty('--category-root-size', available / visibleRows - 1 + 'px');
      } else {
        browser.style.removeProperty('--category-browser-height');
      }
      updateRootOverflow();
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const resize = new ResizeObserver(schedule);
    resize.observe(roots);
    for (const child of roots.children) resize.observe(child);
    const observeShell = () => {
      for (const element of shell.querySelectorAll(
        '.shell-mobile-nav, .shell-mobile-basket, .shell-header, .category-directory__heading',
      ))
        resize.observe(element);
      schedule();
    };
    const mutations = new MutationObserver(observeShell);
    mutations.observe(shell, { childList: true, subtree: true });
    observeShell();
    window.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutations.disconnect();
      window.removeEventListener('resize', schedule);
      window.visualViewport?.removeEventListener('resize', schedule);
    };
  }, [categories]);
  return (
    <div className="category-directory">
      <header className="category-directory__heading">
        <h1>دسته‌بندی محصولات</h1>
      </header>
      {selected ? (
        <div className="category-browser" ref={browserRef}>
          <div className="category-browser__rail" data-more={hasMoreRoots}>
            <nav
              ref={rootsRef}
              onScroll={updateRootOverflow}
              className="category-browser__roots"
              aria-label="دسته‌بندی‌های اصلی"
            >
              {groups.map(({ root }) => (
                <button
                  key={root.id}
                  type="button"
                  aria-pressed={selected.root.id === root.id}
                  aria-controls={panelId}
                  onClick={() => setSelectedId(root.id)}
                >
                  <CategoryArtwork category={root} rail />
                  <span>{root.name}</span>
                </button>
              ))}
            </nav>
          </div>
          <section
            id={panelId}
            className={
              selected.children.length
                ? 'category-browser__panel'
                : 'category-browser__panel category-browser__panel--leaf'
            }
            aria-label={selected.root.name}
            key={selected.root.id}
          >
            {selected.children.length ? (
              <>
                <a className="category-browser__all" href={selected.root.path}>
                  همه محصولات {selected.root.name}
                  <ChevronLeft aria-hidden="true" />
                </a>
                <h2>{selected.root.name}</h2>
                <CategoryChildren
                  categories={selected.children.map(({ category }) => category)}
                  parentId={selected.root.id}
                />
              </>
            ) : (
              <a className="category-browser__leaf-card" href={selected.root.path}>
                <CategoryArtwork category={selected.root} />
                <h2>محصولات {selected.root.name}</h2>
                <span>
                  مشاهده همه محصولات
                  <ChevronLeft aria-hidden="true" />
                </span>
              </a>
            )}
          </section>
        </div>
      ) : (
        <p className="category-directory__empty">فعلاً دسته‌بندی قابل نمایش وجود ندارد.</p>
      )}
      <noscript>
        <nav aria-label="همه دسته‌بندی‌ها">
          {orderedDirectory(categories).map(({ category }) => (
            <p key={category.id}>
              <a href={category.path}>{category.name}</a>
            </p>
          ))}
        </nav>
      </noscript>
      <a className="category-directory__all" href="/search">
        جستجو در همه محصولات
      </a>
    </div>
  );
}
