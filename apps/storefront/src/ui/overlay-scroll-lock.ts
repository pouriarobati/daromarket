/**
 * Shared scroll-lock for Storefront modal overlays. The first overlay owns the
 * captured scroll position; nested overlays release independently.
 */
let lockCount = 0;
let restoreBody: (() => void) | null = null;

export function lockBackgroundScroll(): () => void {
  if (typeof window === 'undefined') return () => {};

  if (lockCount === 0) {
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const body = document.body.style;
    const html = document.documentElement.style;
    const previous = {
      position: body.position,
      top: body.top,
      left: body.left,
      right: body.right,
      width: body.width,
      overflow: body.overflow,
      htmlOverflow: html.overflow,
    };

    // position:fixed also stops Safari's page rubber-band while a sheet scrolls.
    body.position = 'fixed';
    body.top = `-${scrollY}px`;
    body.left = '0';
    body.right = '0';
    body.width = '100%';
    body.overflow = 'hidden';
    html.overflow = 'hidden';

    restoreBody = () => {
      body.position = previous.position;
      body.top = previous.top;
      body.left = previous.left;
      body.right = previous.right;
      body.width = previous.width;
      body.overflow = previous.overflow;
      html.overflow = previous.htmlOverflow;
      window.scrollTo(scrollX, scrollY);
    };
  }

  lockCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount -= 1;
    if (lockCount === 0) {
      const restore = restoreBody;
      restoreBody = null;
      restore?.();
    }
  };
}
