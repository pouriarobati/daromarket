'use client';

import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

export const HERO_ROTATION_INTERVAL_MS = 6_000;

interface HeroCarouselProps {
  label: string;
  children: ReactNode;
}

export function HeroCarousel({ label, children }: HeroCarouselProps) {
  const slides = Children.toArray(children);
  const count = slides.length;
  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const rotationPointerIntent = useRef<boolean | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [inViewport, setInViewport] = useState(true);
  const [pageVisible, setPageVisible] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  const showSlide = useCallback(
    (nextIndex: number, manual = false) => {
      if (manual) setAutoPlay(false);
      const viewport = viewportRef.current;
      const slide = viewport?.children.item(nextIndex);
      if (!viewport || !(slide instanceof HTMLElement)) return;
      const delta = slide.getBoundingClientRect().left - viewport.getBoundingClientRect().left;
      viewport.scrollBy({ left: delta, behavior: reducedMotion ? 'auto' : 'smooth' });
      setActiveIndex(nextIndex);
    },
    [reducedMotion],
  );

  const syncIndex = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    let nearest = 0;
    let distance = Number.POSITIVE_INFINITY;
    Array.from(viewport.children).forEach((slide, index) => {
      const slideRect = slide.getBoundingClientRect();
      const candidate = Math.abs(slideRect.left + slideRect.width / 2 - center);
      if (candidate < distance) {
        distance = candidate;
        nearest = index;
      }
    });
    setActiveIndex(nearest);
  }, []);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => {
      setReducedMotion(preference.matches);
      if (preference.matches) setAutoPlay(false);
    };
    syncMotion();
    preference.addEventListener('change', syncMotion);
    return () => preference.removeEventListener('change', syncMotion);
  }, []);

  useEffect(() => {
    const syncVisibility = () => setPageVisible(!document.hidden);
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setInViewport(Boolean(entry?.isIntersecting)),
      { threshold: 0.25 },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (count < 2 || !autoPlay || hovered || !inViewport || !pageVisible) return;
    const timer = window.setTimeout(
      () => showSlide((activeIndex + 1) % count),
      HERO_ROTATION_INTERVAL_MS,
    );
    return () => window.clearTimeout(timer);
  }, [activeIndex, autoPlay, count, hovered, inViewport, pageVisible, reducedMotion, showSlide]);

  if (!count) return null;

  return (
    <div
      ref={rootRef}
      className="home-hero-carousel"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setAutoPlay(false)}
    >
      <div
        ref={viewportRef}
        className="home-banners__single home-hero-carousel__viewport"
        role="region"
        aria-roledescription="carousel"
        aria-label={label}
        aria-live={autoPlay ? 'off' : 'polite'}
        tabIndex={0}
        onScroll={syncIndex}
        onPointerDown={() => setAutoPlay(false)}
        onWheel={() => setAutoPlay(false)}
      >
        {slides}
      </div>
      {count > 1 && (
        <>
          <button
            className="home-hero-carousel__arrow home-hero-carousel__arrow--previous"
            type="button"
            aria-label="بنر قبلی"
            onClick={() => showSlide((activeIndex - 1 + count) % count, true)}
          >
            <span aria-hidden="true">›</span>
          </button>
          <button
            className="home-hero-carousel__arrow home-hero-carousel__arrow--next"
            type="button"
            aria-label="بنر بعدی"
            onClick={() => showSlide((activeIndex + 1) % count, true)}
          >
            <span aria-hidden="true">‹</span>
          </button>
          <div className="home-hero-carousel__pagination" role="group" aria-label="انتخاب بنر">
            {slides.map((_, index) => (
              <button
                className="home-hero-carousel__dot"
                type="button"
                key={index}
                aria-label={`بنر ${index + 1} از ${count}`}
                aria-current={index === activeIndex ? 'true' : undefined}
                onClick={() => showSlide(index, true)}
              />
            ))}
          </div>
          <button
            className="home-hero-carousel__rotation"
            type="button"
            aria-label={autoPlay ? 'توقف نمایش خودکار بنرها' : 'شروع نمایش خودکار بنرها'}
            onPointerDown={() => {
              rotationPointerIntent.current = autoPlay;
            }}
            onClick={() => {
              const pointerIntent = rotationPointerIntent.current;
              rotationPointerIntent.current = null;
              setAutoPlay(pointerIntent === null ? (current) => !current : !pointerIntent);
            }}
          >
            <span aria-hidden="true">{autoPlay ? 'Ⅱ' : '▶'}</span>
          </button>
        </>
      )}
    </div>
  );
}
