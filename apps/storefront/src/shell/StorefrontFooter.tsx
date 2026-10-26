import type { ReactNode } from 'react';
import { Mail, MapPin, Phone, ReceiptText } from 'lucide-react';
import { STORE_PROFILE } from '../store/store-profile.ts';

function FooterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="shell-footer__group">
      <summary>{title}</summary>
      <ul role="list">{children}</ul>
    </details>
  );
}

export function StorefrontFooter() {
  return (
    <footer className="shell-footer">
      <div className="ui-container">
        <div className="shell-footer__main">
          <section className="shell-footer__identity">
            <div className="shell-footer__brand">
              <img
                className="shell-footer__logo"
                src="/brand/approved-horizontal-transparent.png"
                width={920}
                height={255}
                alt="دارومارکت"
                loading="lazy"
              />
            </div>
            <p className="shell-footer__summary">
              همراه شما برای دسترسی ساده‌تر به محصولات سلامت، مکمل و مراقبت شخصی.
            </p>
          </section>

          <FooterGroup title="لینک‌های مفید">
            <li>
              <a href="#footer-contact">تماس با ما</a>
            </li>
            <li>
              <a href="/search">همه محصولات</a>
            </li>
            <li>
              <a href="/blog">همه مقالات و خواندنی‌ها</a>
            </li>
          </FooterGroup>

          <FooterGroup title="دسترسی سریع">
            <li>
              <a href="/">صفحه اصلی</a>
            </li>
            <li>
              <a href="/cart">سبد خرید</a>
            </li>
          </FooterGroup>

          <FooterGroup title="حساب کاربری">
            <li>
              <a href="/account">حساب کاربری من</a>
            </li>
            <li>
              <a href="/account#orders">سفارشات من</a>
            </li>
            <li>
              <a href="/account">جزئیات حساب</a>
            </li>
          </FooterGroup>
        </div>

        <section
          id="footer-contact"
          className="shell-footer__contact"
          aria-labelledby="footer-contact-title"
        >
          <div>
            <h2 id="footer-contact-title">اطلاعات تماس</h2>
            <p>برای راهنمایی خرید و پیگیری سفارش با ما در ارتباط باشید.</p>
          </div>
          <address>
            <a href="mailto:info@daromarket.com">
              <Mail aria-hidden="true" /> info@daromarket.com
            </a>
            <a href={STORE_PROFILE.phoneHref}>
              <Phone aria-hidden="true" /> داروخانه:{' '}
              <bdi dir="ltr">{STORE_PROFILE.phoneDisplay}</bdi>
            </a>
            <a href={STORE_PROFILE.trackingPhoneHref}>
              <ReceiptText aria-hidden="true" /> پیگیری سفارشات:{' '}
              <bdi dir="ltr">{STORE_PROFILE.trackingPhoneDisplay}</bdi>
            </a>
            <a href={STORE_PROFILE.directionsUrl} target="_blank" rel="noopener noreferrer">
              <MapPin aria-hidden="true" /> {STORE_PROFILE.address} — جستجوی نشانی روی نقشه
            </a>
          </address>
          <div className="shell-footer__trust-badges" aria-label="مجوزها و نمادهای دارومارکت">
            <div className="shell-footer__trust-emblems">
              <img
                className="shell-footer__rezi"
                src="/trust/rezi-production.webp"
                width={150}
                height={150}
                loading="lazy"
                alt="نشان رضی دارومارکت"
              />
              <a
                className="shell-footer__trust-seal"
                aria-label="مشاهده اعتبار دارومارکت در اینماد"
                href="https://trustseal.enamad.ir/?id=57633&Code=jBvEnopWwjrbhAHStPfd"
                target="_blank"
                rel="noopener noreferrer"
                referrerPolicy="origin"
              >
                <span className="shell-footer__trust-seal-media">
                  <img
                    src="/trust/enamad-production.png"
                    width={290}
                    height={300}
                    loading="lazy"
                    alt="لوگوی نماد اعتماد الکترونیکی دارومارکت"
                  />
                </span>
              </a>
            </div>
            <img
              className="shell-footer__license"
              src="/trust/pharmacy-license-production.jpg"
              width={663}
              height={1024}
              loading="lazy"
              alt="تصویر مجوز داروخانه دارومارکت"
            />
          </div>
        </section>

        <div className="shell-footer__bottom">
          <small>© دارومارکت — تمامی حقوق محفوظ است.</small>
          <small>هفت روز هفته پاسخگوی شما هستیم.</small>
        </div>
      </div>
    </footer>
  );
}
