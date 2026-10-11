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
                className="shell-footer__emblem"
                src="/brand/daromarket-emblem.svg"
                width={48}
                height={48}
                alt=""
                aria-hidden="true"
                loading="lazy"
              />
              <span className="shell-footer__wordmark">دارومارکت</span>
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
              <Phone aria-hidden="true" /> داروخانه: {STORE_PROFILE.phoneDisplay}
            </a>
            <a href="tel:+989337735451">
              <ReceiptText aria-hidden="true" /> پیگیری سفارشات: ۰۹۳۳۷۷۳۵۴۵۱
            </a>
            <span>
              <MapPin aria-hidden="true" /> {STORE_PROFILE.address}
            </span>
          </address>
          <a
            className="shell-footer__trust-seal"
            href="https://trustseal.enamad.ir/?id=57633&Code=jBvEnopWwjrbhAHStPfd"
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="origin"
          >
            <span className="shell-footer__trust-seal-media" aria-hidden="true">
              <img
                className="shell-footer__enamad-image"
                src="https://trustseal.enamad.ir/logo.aspx?id=57633&Code=jBvEnopWwjrbhAHStPfd"
                width={100}
                height={100}
                alt=""
                loading="lazy"
                referrerPolicy="origin"
              />
            </span>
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
