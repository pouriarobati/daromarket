import type { ReactNode } from 'react';
import '../src/ui/tokens.css';
import '../src/ui/foundations.css';
import '../src/ui/primitives.css';
import '../public/functional.css';
export const metadata = { title: 'دارومارکت', robots: { index: true, follow: true } };
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body>
        <header>
          <a href="/">دارومارکت</a>
        </header>
        {children}
      </body>
    </html>
  );
}
