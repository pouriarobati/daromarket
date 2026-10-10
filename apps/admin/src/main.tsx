import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { createApiClient } from '@daromarket/api-client';
import { FoundationPage } from './FoundationPage.js';
import { publicConfig } from './config/browser.js';
import { CommerceApp } from './CommerceApp.js';
import '@fontsource-variable/vazirmatn';
import './functional.css';

function FoundationRoute() {
  const [available, setAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    void createApiClient(publicConfig.apiOrigin)
      .getLiveness()
      .then(
        () => active && setAvailable(true),
        () => active && setAvailable(false),
      );
    return () => {
      active = false;
    };
  }, []);
  return <FoundationPage available={available} />;
}

const commerceRoutes = [
  '/',
  '/operations/import-export',
  '/operations/data-quality',
  '/operations/reconciliation',
  '/operations/audit',
  '/operations/jobs',
  '/access',
  '/seo',
  '/inventory/ledger',
  '/pricing',
  '/settings/checkout',
  '/notifications',
  '/customers',
  '/customers/:id',
  '/shipments',
  '/shipping',
  '/payments',
  '/payments/:id',
  '/orders',
  '/orders/:id',
  '/content/articles',
  '/content/articles/new',
  '/content/articles/:id',
  '/content/reviews',
  '/content/reviews/:id',
  '/analytics',
  '/marketing',
  '/marketing/sms',
  '/marketing/promotions',
  '/marketing/promotions/new',
  '/marketing/promotions/:id',
  '/marketing/feature-flags',
  '/marketing/feature-flags/new',
  '/marketing/feature-flags/:id',
  '/catalog/products',
  '/catalog/products/new',
  '/catalog/product-presentation',
  '/catalog/brands',
  '/catalog/categories',
  '/catalog/categories/new',
  '/catalog/categories/:id',
  '/catalog/categories/:id/ranking',
  '/catalog/subcategories/new',
  '/catalog/brands/new',
  '/catalog/brands/:id',
  '/merchandising/home-template',
  '/merchandising/collections',
  '/merchandising/rules',
  '/merchandising/collections/new',
  '/merchandising/collections/:id',
  '/merchandising/banners',
  '/merchandising/banners/new',
  '/merchandising/banners/:id',
  '/merchandising/banner-lists',
  '/merchandising/banner-lists/new',
  '/merchandising/banner-lists/:id',
  '/merchandising/landings',
  '/merchandising/landings/new',
  '/merchandising/landings/:id',
  '/products/:id',
].map((path) => ({ path, element: <CommerceApp /> }));

const router = createBrowserRouter([
  ...commerceRoutes,
  { path: '/foundation', element: <FoundationRoute /> },
  {
    path: '*',
    element: (
      <main>
        <h1>Page not found</h1>
      </main>
    ),
  },
]);

const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');
createRoot(root).render(<RouterProvider router={router} />);
