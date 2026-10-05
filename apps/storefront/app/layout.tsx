import type { ReactNode } from 'react';
import { loadStorefrontFeatures, loadStorefrontRelease } from '../src/config/server.ts';
import { StorefrontRum } from '../src/analytics/StorefrontRum.tsx';
import { StorefrontFeaturesProvider } from '../src/config/FeatureFlags.tsx';
import '@fontsource-variable/vazirmatn';
import '../src/ui/tokens.css';
import '../src/ui/foundations.css';
import '../src/ui/primitives.css';
import '../src/shell/shell.css';
import '../src/product-discovery/discovery-sort.css';
import '../src/product-discovery/progressive-product-grid.css';
import '../src/product-discovery/brand-facet.css';
import '../src/search/search.css';
import '../src/account/account.css';
import '../src/ui/storefront-theme.css';
import '../src/cart/cart-action.css';
import '../src/wishlist/wishlist.css';
import '../src/back-in-stock/back-in-stock.css';
import '../src/product-discovery/product-card.css';
import '../src/plp/plp.css';
import '../src/pdp/pdp.css';
import '../src/home/homepage.css';
import '../src/cart/cart.css';
export const metadata = { title: 'دارومارکت', robots: { index: true, follow: true } };
export default function Layout({ children }: { children: ReactNode }) {
  const release = loadStorefrontRelease();
  return (
    <html lang="fa" dir="rtl">
      <body>
        <StorefrontRum release={release} />
        <StorefrontFeaturesProvider value={loadStorefrontFeatures()}>
          {children}
        </StorefrontFeaturesProvider>
      </body>
    </html>
  );
}
