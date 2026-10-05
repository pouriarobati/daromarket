import type { components } from '@daromarket/api-client';

type S = components['schemas'];
export type RumRouteClass = S['StorefrontRumRouteClass'];
export type RumDeviceClass = S['StorefrontRumDeviceClass'];
export type RumNavigationType = S['StorefrontRumNavigationType'];

export function rumRouteClass(pathname: string): RumRouteClass {
  if (pathname === '/') return 'home';
  if (pathname === '/search' || pathname.startsWith('/search/')) return 'search';
  if (pathname === '/cart' || pathname.startsWith('/cart/')) return 'cart';
  if (pathname === '/checkout' || pathname.startsWith('/checkout/')) return 'checkout';
  if (pathname === '/account' || pathname.startsWith('/account/')) return 'account';
  if (pathname === '/login' || pathname.startsWith('/login/')) return 'login';
  if (pathname.startsWith('/product-category/')) return 'category';
  if (pathname.startsWith('/brand/')) return 'brand';
  if (pathname.startsWith('/product/')) return 'product';
  if (pathname.startsWith('/collection/')) return 'collection';
  if (pathname.startsWith('/blog/') || pathname === '/blog') return 'content';
  return 'other';
}

export function rumDeviceClass(width: number): RumDeviceClass {
  if (width < 768) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

export function rumNavigationType(value: string | undefined): RumNavigationType {
  if (value === 'navigate') return 'navigate';
  if (value === 'reload') return 'reload';
  if (value === 'back-forward' || value === 'back_forward' || value === 'back-forward-cache')
    return 'back_forward';
  if (value === 'prerender') return 'prerender';
  if (value === 'restore') return 'restore';
  return 'unknown';
}
