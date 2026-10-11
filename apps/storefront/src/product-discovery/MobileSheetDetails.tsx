'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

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

    // Fixing the body instead of just setting overflow:hidden also locks iOS Safari.
    const scrollY = window.scrollY;
    const previousBody = {
      position: document.body.style.position,
      top: document.body.style.top,
      left: document.body.style.left,
      right: document.body.style.right,
      width: document.body.style.width,
      overflow: document.body.style.overflow,
    };
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.position = 'fixed';
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.width = '100%';
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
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
      Object.assign(document.body.style, previousBody);
      document.documentElement.style.overflow = previousHtmlOverflow;
      window.scrollTo(0, scrollY);
    };
  }, [open, title]);

  return (
    <details
      className={`${className} mobile-sheet`}
      ref={detailsRef}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      {children}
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
