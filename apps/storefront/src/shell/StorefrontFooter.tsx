import type { ReactNode } from 'react';

type TrustIcon = 'shield' | 'fresh' | 'truck' | 'card' | 'support';

const trustItems: Array<{ icon: TrustIcon; title: string; text: string }> = [
  { icon: 'shield', title: 'ضمانت اصالت', text: 'فقط اورجینال' },
  { icon: 'fresh', title: 'محصولات بروز', text: 'جدیدترین‌ها' },
  { icon: 'truck', title: 'ارسال سریع', text: 'پیک و پست' },
  { icon: 'card', title: 'پرداخت امن', text: 'کارت‌های عضو شتاب' },
  { icon: 'support', title: 'پشتیبانی سریع', text: 'پاسخگویی سریع' },
];

function TrustMark({ name }: { name: TrustIcon }) {
  const content =
    name === 'shield' ? (
      <><path d="M12 3 5.5 5.5v5.2c0 4.4 2.5 7.7 6.5 10 4-2.3 6.5-5.6 6.5-10V5.5L12 3Z" /><path d="m9 12 2 2 4-4" /></>
    ) : name === 'fresh' ? (
      <><path d="M20 7v5h-5" /><path d="M19 12a7 7 0 1 1-2-5" /><path d="m17 5 3 2" /></>
    ) : name === 'truck' ? (
      <><path d="M3 6h11v10H3z" /><path d="M14 9h3l4 4v3h-7z" /><circle cx="7" cy="18" r="1.5" /><circle cx="17" cy="18" r="1.5" /></>
    ) : name === 'card' ? (
      <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h4" /></>
    ) : (
      <><path d="M5 13v-2a7 7 0 0 1 14 0v2" /><path d="M5 12H3v5h4v-5H5ZM19 12h2v5h-4v-5h2Z" /><path d="M17 19c-1 1-2.7 1.5-5 1.5" /></>
    );
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {content}
    </svg>
  );
}

function FooterGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="shell-footer__group">
      <h2>{title}</h2>
      <ul role="list">{children}</ul>
    </section>
  );
}

export function StorefrontFooter({ currentPath }: { currentPath?: string | undefined }) {
  return (
    <footer className="shell-footer">
      <div className="ui-container">
        <section className="shell-footer__trust" aria-label="مزایای خرید از دارومارکت">
          {trustItems.map((item) => (
            <article key={item.title} className="shell-footer__trust-item">
              <span className="shell-footer__trust-icon"><TrustMark name={item.icon} /></span>
              <span><strong>{item.title}</strong><small>{item.text}</small></span>
            </article>
          ))}
        </section>

        <div className="shell-footer__main">
          <section className="shell-footer__identity">
            <div className="shell-footer__brand">
              <span className="shell-brand__mark" aria-hidden="true">د</span>
              <div><p>دارومارکت</p><small>DAROMARKET</small></div>
            </div>
            <p className="shell-footer__summary">
              همراه شما برای دسترسی ساده‌تر به محصولات سلامت، مکمل و مراقبت شخصی.
            </p>
          </section>

          <FooterGroup title="لینک‌های مفید">
            <li><a href="#footer-contact">تماس با ما</a></li>
            <li>
              <a href="/search" aria-current={currentPath === '/search' ? 'page' : undefined}>
                همه محصولات
              </a>
            </li>
          </FooterGroup>

          <FooterGroup title="دسترسی سریع">
            <li><a href="#footer-contact">تماس با ما</a></li>
            <li>
              <a href="/search" aria-current={currentPath === '/search' ? 'page' : undefined}>
                همه محصولات
              </a>
            </li>
          </FooterGroup>

          <FooterGroup title="حساب کاربری">
            <li>
              <a href="/account" aria-current={currentPath === '/account' ? 'page' : undefined}>
                حساب کاربری من
              </a>
            </li>
            <li><a href="/account#orders">سفارشات من</a></li>
            <li><a href="/account">جزئیات حساب</a></li>
          </FooterGroup>
        </div>

        <section id="footer-contact" className="shell-footer__contact" aria-labelledby="footer-contact-title">
          <div>
            <h2 id="footer-contact-title">اطلاعات تماس</h2>
            <p>برای راهنمایی خرید و پیگیری سفارش با ما در ارتباط باشید.</p>
          </div>
          <address>
            <a href="mailto:info@daromarket.com"><span aria-hidden="true">✉</span> info@daromarket.com</a>
            <a href="tel:+985143344359"><span aria-hidden="true">☎</span> داروخانه: ۰۵۱-۴۳۳۴۴۳۵۹</a>
            <a href="tel:+989337735451"><span aria-hidden="true">◉</span> پیگیری سفارشات: ۰۹۳۳۷۷۳۵۴۵۱</a>
            <span><span aria-hidden="true">⌖</span> نیشابور، میدان امام خمینی، داروخانه دکتر صومعه</span>
          </address>
          <a
            className="shell-footer__trust-seal"
            href="https://trustseal.enamad.ir/?id=57633&Code=jBvEnopWwjrbhAHStPfd"
            target="_blank"
            rel="noopener noreferrer"
          >
            <strong>نماد اعتماد الکترونیکی</strong>
            <small>مشاهده اعتبار در اینماد</small>
          </a>
        </section>

        <div className="shell-footer__bottom">
          <small>© دارومارکت — تمامی حقوق محفوظ است.</small>
          <small>هفت روز هفته پاسخگوی شما هستیم.</small>
        </div>
      </div>
    </footer>
  );
}
