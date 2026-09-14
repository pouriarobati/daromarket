import { createCommerceClient } from '@daromarket/api-client';
import { loadStorefrontConfig } from '../src/config/server';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const config = loadStorefrontConfig();
  const navigation = await createCommerceClient(config.apiOrigin).call('storefront.navigation');
  return (
    <main>
      <h1>دارومارکت</h1>
      <nav aria-label="دسته‌بندی محصولات">
        <ul>
          {navigation.categories.map((c) => (
            <li key={c.id}>
              <a href={c.path}>{c.name}</a>
            </li>
          ))}
        </ul>
      </nav>
      {!navigation.categories.length && <p>دسته‌بندی منتشرشده‌ای وجود ندارد.</p>}
    </main>
  );
}
