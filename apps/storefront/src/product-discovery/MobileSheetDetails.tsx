'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { lockBackgroundScroll } from '../ui/overlay-scroll-lock.ts';

const MOBILE_QUERY = '(max-width: 63.99rem)';
const FOCUSABLE =
  'summary, a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function MobileSheetDetails({
  className,
  title,
  children,
}: {
  className: string;
  title: string;
  children: ReactNode;
}) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const details = detailsRef.current;
    if (!open || !details || !window.matchMedia(MOBILE_QUERY).matches) return;

    const releaseScrollLock = lockBackgroundScroll();
    details.setAttribute('role', 'dialog');
    details.setAttribute('aria-modal', 'true');
    details.setAttribute('aria-label', title);

    const summary = details.querySelector<HTMLElement>(':scope > summary');
    summary?.focus({ preventScroll: true });

    function closeSheet() {
      if (!details) return;
      details.open = false;
      setOpen(false);
      summary?.focus({ preventScroll: true });
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeSheet();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusables = Array.from(details!.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (element) => element.getClientRects().length > 0,
      );
      if (!focusables.length) {
        event.preventDefault();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (
        event.shiftKey &&
        (document.activeElement === first || !details!.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || !details!.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    }

    const mq = window.matchMedia(MOBILE_QUERY);
    const onViewportChange = () => {
      if (!mq.matches) closeSheet();
    };
    document.addEventListener('keydown', onKeyDown, true);
    mq.addEventListener('change', onViewportChange);

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      mq.removeEventListener('change', onViewportChange);
      details.removeAttribute('role');
      details.removeAttribute('aria-modal');
      details.removeAttribute('aria-label');
      releaseScrollLock();
    };
  }, [open, title]);

  return (
    <details
      className={`${className} mobile-sheet`}
      ref={detailsRef}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      {children}
      <button
        type="button"
        className="mobile-sheet__close"
        aria-label="بستن پنجره فیلترها"
        onClick={() => {
          const details = detailsRef.current;
          if (details) details.open = false;
          setOpen(false);
          details?.querySelector<HTMLElement>(':scope > summary')?.focus({ preventScroll: true });
        }}
      >
        بستن ×
      </button>
      <div
        className="mobile-sheet__backdrop"
        aria-hidden="true"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const details = detailsRef.current;
          if (details) details.open = false;
          setOpen(false);
          details?.querySelector<HTMLElement>(':scope > summary')?.focus({ preventScroll: true });
        }}
      />
    </details>
  );
}
