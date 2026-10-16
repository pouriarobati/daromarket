'use client';

import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function BannerListCarousel({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  const slides = Children.toArray(children);
  const count = slides.length;
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [userInteracted, setUserInteracted] = useState(false);

  const goTo = useCallback((index: number, smooth = true) => {
    const track = trackRef.current;
    const slide = track?.children.item(index);
    if (!(track && slide instanceof HTMLElement)) return;
    const trackRect = track.getBoundingClientRect();
    const slideRect = slide.getBoundingClientRect();
    const delta = slideRect.left + slideRect.width / 2 - (trackRect.left + trackRect.width / 2);
    const animate = smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollBy({ left: delta, behavior: animate ? 'smooth' : 'instant' });
    setActive(index);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || count < 2) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const center = track.getBoundingClientRect().left + track.clientWidth / 2;
        let nearest = 0;
        let nearestDistance = Infinity;
        Array.from(track.children).forEach((slide, index) => {
          const rect = slide.getBoundingClientRect();
          const distance = Math.abs(rect.left + rect.width / 2 - center);
          if (distance < nearestDistance) {
            nearest = index;
            nearestDistance = distance;
          }
        });
        setActive(nearest);
      });
    };
    track.addEventListener('scroll', update, { passive: true });
    const resize = new ResizeObserver(update);
    resize.observe(track);
    return () => {
      track.removeEventListener('scroll', update);
      resize.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [count]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || count < 2) return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(Boolean(entry?.isIntersecting)),
      { threshold: 0.5 },
    );
    observer.observe(track);
    return () => observer.disconnect();
  }, [count]);

  useEffect(() => {
    if (count < 2 || !isVisible || isPaused || userInteracted) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotion.matches) return;
    const timer = window.setInterval(() => {
      goTo((active + 1) % count);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [active, count, goTo, isPaused, isVisible, userInteracted]);

  const navigate = (index: number) => {
    setUserInteracted(true);
    goTo(index);
  };

  return (
    <div
      className="home-banners__carousel"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsPaused(false);
      }}
    >
      <div
        ref={trackRef}
        className="home-banners__list"
        role="region"
        aria-roledescription="carousel"
        aria-label={label}
        tabIndex={0}
        onPointerDown={() => setUserInteracted(true)}
        onKeyDown={(event) => {
          if (count < 2) return;
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            navigate(Math.max(0, Math.min(count - 1, active + (event.key === 'ArrowLeft' ? 1 : -1))));
          }
        }}
      >
        {slides}
      </div>
      {count > 1 && (
        <>
          <button
            className="home-banners__arrow home-banners__arrow--previous"
            type="button"
            aria-label="بنر قبلی"
            disabled={active === 0}
            onClick={() => navigate(active - 1)}
          >
            <ChevronRight aria-hidden="true" size={20} />
          </button>
          <button
            className="home-banners__arrow home-banners__arrow--next"
            type="button"
            aria-label="بنر بعدی"
            disabled={active === count - 1}
            onClick={() => navigate(active + 1)}
          >
            <ChevronLeft aria-hidden="true" size={20} />
          </button>
          <div className="home-banners__pagination" role="group" aria-label="انتخاب بنر">
            {slides.map((_, index) => (
              <button
                key={index}
                type="button"
                className={'home-banners__dot' + (index === active ? ' home-banners__dot--active' : '')}
                aria-label={`نمایش بنر ${index + 1} از ${count}`}
                aria-current={index === active ? 'true' : undefined}
                onClick={() => navigate(index)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
