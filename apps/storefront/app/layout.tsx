import type { ReactNode } from 'react';
export const metadata = { title: 'Daromarket foundation', robots: { index: false, follow: false } };
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
