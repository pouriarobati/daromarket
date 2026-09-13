import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { createApiClient } from '@daromarket/api-client';
import { FoundationPage } from './FoundationPage.js';
import { publicConfig } from './config/browser.js';
function FoundationRoute() {
  const [available, setAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    void createApiClient(publicConfig.apiOrigin)
      .getLiveness()
      .then(
        () => {
          if (active) setAvailable(true);
        },
        () => {
          if (active) setAvailable(false);
        },
      );
    return () => {
      active = false;
    };
  }, []);
  return <FoundationPage available={available} />;
}
const router = createBrowserRouter([
  { path: '/', element: <FoundationRoute /> },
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
