import type { ReactNode } from 'react';
import {
  loadStorefrontFeatures,
  loadStorefrontRelease,
  loadStorefrontConfig,
  storefrontMetadataBase,
} from '../src/config/server.ts';
import { StorefrontRum } from '../src/analytics/StorefrontRum.tsx';
import { StorefrontRuntimeFeatures } from '../src/config/StorefrontRuntimeFeatures.tsx';
import { operationalKillActive } from '../src/feature-flags/server.ts';
import '../src/ui/tokens.css';
import '../src/ui/foundations.css';
import '../src/ui/primitives.css';
import '../src/shell/shell.css';
import '../src/shell/mobile-navigation.css';
import '../src/shell/mobile-sticky-basket.css';
import '../src/product-discovery/discovery-sort.css';
import '../src/product-discovery/progressive-product-grid.css';
import '../src/product-discovery/brand-facet.css';
import '../src/search/search.css';
import '../src/account/account.css';
import '../src/geo/geo.css';
import '../src/ui/storefront-theme.css';
import '../src/cart/cart-action.css';
import '../src/wishlist/wishlist.css';
import '../src/back-in-stock/back-in-stock.css';
import '../src/reviews/customer-review.css';
import '../src/product-discovery/product-card.css';
import '../src/product-discovery/product-quick-view.css';
import '../src/plp/plp.css';
import '../src/product-discovery/mobile-sheet.css';
import '../src/pdp/pdp.css';
import '../src/home/homepage.css';
import '../src/content/content.css';
import '../src/cart/cart.css';
export const metadata = {
  title: 'دارومارکت',
  robots: { index: true, follow: true },
  metadataBase: storefrontMetadataBase(),
  icons: { icon: '/icon.png?v=transparent-20261015', apple: '/apple-icon.png' },
  openGraph: {
    siteName: 'دارومارکت',
    images: [
      { url: '/brand/approved-square.webp', width: 900, height: 954, alt: 'نشان و نام دارومارکت' },
    ],
  },
};
export default async function Layout({ children }: { children: ReactNode }) {
  const release = loadStorefrontRelease();
  const configuredFeatures = loadStorefrontFeatures();
  const clientMode = loadStorefrontConfig().renderMode === 'client';
  const quantityControlsKilled = clientMode
    ? false
    : await operationalKillActive('ops.kill.storefront.cart_quantity_controls');
  const features = {
    ...configuredFeatures,
    cartQuantityControls: configuredFeatures.cartQuantityControls && !quantityControlsKilled,
  };
  return (
    <html lang="fa" dir="rtl">
      <head>
        <link
          rel="preload"
          href="/fonts/IRANSansXV.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <StorefrontRum release={release} />
        <StorefrontRuntimeFeatures features={features} clientMode={clientMode}>
          {children}
        </StorefrontRuntimeFeatures>
      </body>
    </html>
  );
}
